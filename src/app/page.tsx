"use client";

import React, { useEffect, useState } from "react";
import { PiAuthGate } from "@/components/PiAuthGate";
import { evaluateCombinedTransaction } from "@/lib/threat-engine";
import type {
  MemoAlertItem,
  PiAuthenticatedUser,
  RiskLevel,
  TheftEvidenceReport,
  ThreatScanResult,
} from "@/types/security";

type ThemeMode = "dark" | "light";
type LangMode = "ar" | "en";
type NavSection =
  | "scanner"
  | "phishing"
  | "memos"
  | "reports"
  | "settings"
  | "privacy"
  | "contact";

interface FlaggedRegistryItem {
  id: string;
  target: string;
  targetType: "wallet" | "url";
  reportersCount: number;
  reporterKeys: string[];
  safetyScore: number;
  riskLevel: RiskLevel;
  reasonAr: string;
  reasonEn: string;
  lastUpdated: string;
}

interface ApiReportRecord {
  reportId: string;
  targetType: "wallet" | "url";
  suspectWalletOrUrl: string;
  incidentDate: string;
  txHash?: string;
  summary: string;
  reporterUsername: string;
  reporterKey?: string;
  createdAt: string;
}

interface ChainScanMeta {
  isValidWallet: boolean;
  existsOnChain: boolean;
  horizonReachable: boolean;
  rpcReachable: boolean;
  horizonEndpointUsed: string | null;
  rpcEndpointUsed: string | null;
  lastModifiedLedger?: number;
  homeDomain?: string;
  suspiciousMemosCount: number;
  recentTxCount: number;
}

function analyzeDomainSpoof(rawInput: string, isAr: boolean): {
  domain: string;
  score: number;
  safetyScore: number;
  verdict: "safe" | "suspicious" | "malicious";
  findings: string[];
} {
  const cleaned = rawInput
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .split("/")[0];

  const findings: string[] = [];
  let score = 10;

  if (!cleaned) {
    return {
      domain: "—",
      score: 0,
      safetyScore: 50,
      verdict: "suspicious",
      findings: [isAr ? "أدخل نطاقاً أو رابطاً لتحليله." : "Enter a domain or link to analyze."],
    };
  }

  if (rawInput.trim().toLowerCase().startsWith("http://")) {
    score += 25;
    findings.push(
      isAr ? "يستخدم HTTP غير المشفر بدلاً من HTTPS." : "Uses unencrypted HTTP instead of HTTPS."
    );
  }
  if (cleaned.includes("-") && (cleaned.includes("pi") || cleaned.includes("wallet"))) {
    score += 35;
    findings.push(
      isAr
        ? "بنية نطاق تحتوي على شرطات شائعة في الصفحات المشابهة للتصيد."
        : "Hyphenated brand-like domain structure often used in lookalike pages."
    );
  }
  if (/[^\x00-\x7F]/.test(cleaned)) {
    score += 40;
    findings.push(
      isAr
        ? "يحتوي على أحرف غير لاتينية قد تُستخدم لانتحال شكل نطاق آخر."
        : "Contains non-ASCII characters (potential homograph/IDN lookalike)."
    );
  }
  if (
    cleaned.includes("claim") ||
    cleaned.includes("login") ||
    cleaned.includes("auth") ||
    cleaned.includes("unlock")
  ) {
    score += 30;
    findings.push(
      isAr
        ? "يتضمن كلمات (claim / login / auth / unlock) المرتبطة بصفحات التحقق المزيفة."
        : "Includes action/auth keywords frequently paired with fake verification pages."
    );
  }

  const finalScore = Math.min(100, score);
  if (findings.length === 0) {
    findings.push(
      isAr
        ? "لم تظهر مؤشرات انتحال واضحة في الفحص الأولي للنطاق."
        : "No obvious lookalike or phishing heuristics triggered in local check."
    );
  }

  const verdict: "safe" | "suspicious" | "malicious" =
    finalScore >= 70 ? "malicious" : finalScore >= 35 ? "suspicious" : "safe";

  return {
    domain: cleaned,
    score: finalScore,
    safetyScore: Math.max(0, 100 - finalScore),
    verdict,
    findings,
  };
}

export default function HomePage() {
  const [user, setUser] = useState<PiAuthenticatedUser | null>(null);
  const [theme, setTheme] = useState<ThemeMode>("dark");
  const [lang, setLang] = useState<LangMode>("ar");
  const [section, setSection] = useState<NavSection>("scanner");

  const [flaggedRegistry, setFlaggedRegistry] = useState<FlaggedRegistryItem[]>([]);
  const [registryQuery, setRegistryQuery] = useState("");
  const [registryFilter, setRegistryFilter] = useState<"all" | "wallet" | "url">("all");

  const [targetInput, setTargetInput] = useState("");
  const [memoInput, setMemoInput] = useState("");
  const [scanning, setScanning] = useState(false);
  const [scanResult, setScanResult] = useState<ThreatScanResult | null>(null);
  const [scanSafetyScore, setScanSafetyScore] = useState<number | null>(null);
  const [scanReportersCount, setScanReportersCount] = useState<number>(0);
  const [scanChainMeta, setScanChainMeta] = useState<ChainScanMeta | null>(null);
  const [scanHistory, setScanHistory] = useState<ThreatScanResult[]>([]);
  const [scanStatus, setScanStatus] = useState<string | null>(null);

  const [phishingInput, setPhishingInput] = useState("");
  const [phishingReport, setPhishingReport] = useState<ReturnType<
    typeof analyzeDomainSpoof
  > | null>(null);

  const [memoWalletInput, setMemoWalletInput] = useState("");
  const [memos, setMemos] = useState<MemoAlertItem[]>([]);
  const [loadingMemos, setLoadingMemos] = useState(false);
  const [memoError, setMemoError] = useState<string | null>(null);
  const [onlySuspicious, setOnlySuspicious] = useState(false);

  const [suspectTarget, setSuspectTarget] = useState("");
  const [suspectType, setSuspectType] = useState<"wallet" | "url">("wallet");
  const [incidentDate, setIncidentDate] = useState("2026-12-09");
  const [txHash, setTxHash] = useState("");
  const [evidenceFileName, setEvidenceFileName] = useState<string | null>(null);
  const [evidencePreviewUrl, setEvidencePreviewUrl] = useState<string | null>(null);
  const [summary, setSummary] = useState("");
  const [reports, setReports] = useState<TheftEvidenceReport[]>([]);
  const [reportMsg, setReportMsg] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const [autoStrictWarning, setAutoStrictWarning] = useState(true);
  const [showPreviewBadges, setShowPreviewBadges] = useState(true);
  const [settingsSavedMsg, setSettingsSavedMsg] = useState<string | null>(null);

  const [contactName, setContactName] = useState("");
  const [contactEmail, setContactEmail] = useState("");
  const [contactTopic, setContactTopic] = useState("security-feedback");
  const [contactMessage, setContactMessage] = useState("");
  const [contactSentMsg, setContactSentMsg] = useState<string | null>(null);

  function getActiveReporterKey(): string {
    if (user?.uid) return `uid:${user.uid}`;
    if (user?.username) return `user:${user.username.trim().toLowerCase()}`;
    return "guest:current_session";
  }

  useEffect(() => {
    try {
      const savedTheme = window.localStorage.getItem("trustmesh_theme") as ThemeMode | null;
      const savedLang = window.localStorage.getItem("trustmesh_lang") as LangMode | null;
      if (savedTheme === "dark" || savedTheme === "light") setTheme(savedTheme);
      if (savedLang === "ar" || savedLang === "en") setLang(savedLang);
    } catch {
      // تجاهل أخطاء التخزين المحلي
    }

    void fetch("/api/reports", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { reports?: ApiReportRecord[] } | null) => {
        if (!data?.reports || data.reports.length === 0) return;

        setReports(
          data.reports.map((r) => ({
            reportId: r.reportId,
            reporterUsername: r.reporterUsername || "guest_preview",
            reporterUid: r.reporterKey || "server-synced",
            incidentDate: r.incidentDate,
            suspectWalletOrUrl: r.suspectWalletOrUrl,
            txHash: r.txHash,
            summary: r.summary,
            createdAt: r.createdAt,
          }))
        );

        setFlaggedRegistry((prev) => {
          const next = [...prev];
          for (const rec of data.reports ?? []) {
            const rKey =
              rec.reporterKey ||
              `user:${(rec.reporterUsername || "guest_preview").toLowerCase()}`;
            const idx = next.findIndex(
              (item) => item.target.toLowerCase() === rec.suspectWalletOrUrl.toLowerCase()
            );
            if (idx >= 0) {
              const keysSet = new Set(next[idx].reporterKeys);
              const addedNew = !keysSet.has(rKey);
              keysSet.add(rKey);
              const nextCount = addedNew ? next[idx].reportersCount + 1 : next[idx].reportersCount;
              const nextSafety = addedNew
                ? Math.max(2, next[idx].safetyScore - 4)
                : next[idx].safetyScore;

              next[idx] = {
                ...next[idx],
                reportersCount: nextCount,
                reporterKeys: Array.from(keysSet),
                safetyScore: nextSafety,
                riskLevel: "malicious",
                lastUpdated: rec.incidentDate,
              };
            } else {
              next.unshift({
                id: `FLG-${rec.reportId}`,
                target: rec.suspectWalletOrUrl,
                targetType: rec.targetType,
                reportersCount: 1,
                reporterKeys: [rKey],
                safetyScore: 22,
                riskLevel: "malicious",
                reasonAr: rec.summary,
                reasonEn: rec.summary,
                lastUpdated: rec.incidentDate,
              });
            }
          }
          return next;
        });
      })
      .catch(() => {
        // تجاهل
      });
  }, []);

  function toggleTheme() {
    const next: ThemeMode = theme === "dark" ? "light" : "dark";
    setTheme(next);
    try {
      window.localStorage.setItem("trustmesh_theme", next);
    } catch {
      // تجاهل
    }
  }

  function toggleLang() {
    const next: LangMode = lang === "ar" ? "en" : "ar";
    setLang(next);
    try {
      window.localStorage.setItem("trustmesh_lang", next);
    } catch {
      // تجاهل
    }
  }

  const isDark = theme === "dark";
  const isAr = lang === "ar";

  const palette = {
    pageBg: isDark ? "#060a13" : "#f1f5f9",
    cardBg: isDark ? "#0f172a" : "#ffffff",
    cardSoft: isDark ? "#131f38" : "#f8fafc",
    border: isDark ? "#1e293b" : "#e2e8f0",
    text: isDark ? "#f8fafc" : "#0f172a",
    muted: isDark ? "#94a3b8" : "#475569",
    accent: isDark ? "#38bdf8" : "#2563eb",
    accentBg: isDark ? "rgba(56, 189, 248, 0.14)" : "#eff6ff",
    heroGrad: isDark
      ? "linear-gradient(135deg, #090e1a 0%, #172554 55%, #0c4a6e 100%)"
      : "linear-gradient(135deg, #0f172a 0%, #1d4ed8 60%, #0284c7 100%)",
  };

  const t = {
    topStatus: isAr
      ? "متوافق مع Pi Browser والموبايل • فحص حي عبر Horizon وRPC وسجل بلاغات"
      : "Optimized for Pi Browser & Mobile • Live Horizon/RPC Check & Registry",
    brandSub: "TRUSTMESH PI SECURITY • EXECUTIVE EDITION",
    title: isAr
      ? "منصة TrustMesh لحماية معاملات Pi واستخبارات التهديدات"
      : "TrustMesh Pi Transaction Shield & Threat Intelligence",
    subtitle: isAr
      ? "تحقق من أمان المعاملة والمحفظة والـ Memo قبل التنفيذ عبر التحقق الحي والبلاغات الموثقة — لا يُطلب أي Passphrase أبدًا."
      : "Check transaction, wallet, and Memo safety before acting via live chain checks and verified reports — never enter your Passphrase.",
    zeroPass: isAr ? "بدون Passphrase أبدًا" : "Zero-Passphrase",
    darkBtn: isAr
      ? isDark
        ? "الوضع النهاري"
        : "الوضع الليلي"
      : isDark
        ? "Light Mode"
        : "Dark Mode",
    langBtn: isAr ? "English" : "العربية",
    nav: {
      scanner: isAr ? "فحص المعاملة" : "Tx & Threat Check",
      phishing: isAr ? "حارس التصيد" : "Phishing Guard",
      memos: isAr ? "تنبيهات Memo" : "Memo Alerts",
      reports: isAr ? "البلاغات والمحافظ" : "Reports & Registry",
      settings: isAr ? "الإعدادات" : "Settings",
      privacy: isAr ? "الخصوصية" : "Privacy",
      contact: isAr ? "تواصل معنا" : "Contact Us",
    },
  };

  const inputStyle: React.CSSProperties = {
    width: "100%",
    minWidth: 0,
    boxSizing: "border-box",
    padding: "12px 14px",
    borderRadius: "11px",
    border: `1px solid ${palette.border}`,
    backgroundColor: palette.cardSoft,
    color: palette.text,
    fontSize: "15px",
  };

  async function executeCheck(rawTarget: string, rawMemo: string) {
    setScanning(true);
    setScanStatus(null);
    setScanChainMeta(null);

    const liveRegistryPayload = flaggedRegistry.map((item) => ({
      target: item.target,
      reportersCount: item.reportersCount,
    }));

    try {
      const res = await fetch("/api/scan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          target: rawTarget.trim() || rawMemo.trim(),
          memo: rawMemo.trim(),
          isAr,
          registry: liveRegistryPayload,
        }),
      });
      if (res.ok) {
        const data = (await res.json()) as ThreatScanResult & {
          safetyScore?: number;
          reportersMatched?: number;
          chain?: ChainScanMeta | null;
        };
        const matchedFromRegistry = flaggedRegistry.find(
          (item) =>
            rawTarget.trim() &&
            (item.target.toLowerCase() === rawTarget.trim().toLowerCase() ||
              rawTarget.trim().toLowerCase().includes(item.target.toLowerCase()))
        );

        setScanResult(data);
        setScanSafetyScore(
          typeof data.safetyScore === "number"
            ? data.safetyScore
            : Math.max(0, 100 - data.score)
        );
        setScanReportersCount(
          matchedFromRegistry ? matchedFromRegistry.reportersCount : data.reportersMatched ?? 0
        );
        setScanChainMeta(data.chain ?? null);
        setScanHistory((prev) => [data, ...prev.slice(0, 4)]);
        setScanStatus(
          isAr
            ? "تم التحقق الحي عبر /api/scan (محرك التحليل + Horizon/RPC + السجل الحي)"
            : "Live verification via /api/scan (Engine + Horizon/RPC + Live Registry)"
        );
        setScanning(false);
        return;
      }
    } catch {
      // fallback محلي
    }

    const evaluated = evaluateCombinedTransaction({
      walletOrUrl: rawTarget,
      memoText: rawMemo,
      registry: liveRegistryPayload,
      isAr,
    });

    setScanResult(evaluated.result);
    setScanSafetyScore(evaluated.safetyScore);
    setScanReportersCount(evaluated.reportersMatched);
    setScanHistory((prev) => [evaluated.result, ...prev.slice(0, 4)]);
    setScanStatus(
      isAr
        ? "تقييم فوري متعدد الإشارات (الـ Memo العادي مثل الفواتير لا يُصنّف خطيراً تلقائياً)"
        : "Multi-signal instant check (ordinary memos like bills are not flagged as malicious)"
    );
    setScanning(false);
  }

  function handleCheckSubmit(e: React.FormEvent) {
    e.preventDefault();
    void executeCheck(targetInput, memoInput);
  }

  async function handleFetchWalletMemos(e: React.FormEvent) {
    e.preventDefault();
    const cleanWallet = memoWalletInput.trim();
    if (!cleanWallet) {
      setMemoError(
        isAr
          ? "أدخل عنوان محفظة Pi (يبدأ بـ G) لجلب المعاملات الحية وفحص Memo."
          : "Enter a Pi wallet address (starting with G) to fetch live transactions and Memos."
      );
      return;
    }

    setLoadingMemos(true);
    setMemoError(null);
    try {
      const res = await fetch(
        `/api/memo-guard?wallet=${encodeURIComponent(cleanWallet)}`,
        { cache: "no-store" }
      );
      if (!res.ok) {
        setMemoError(
          isAr ? "تعذر جلب بيانات Memo من الشبكة حالياً." : "Could not fetch Memo data from chain."
        );
        setMemos([]);
      } else {
        const data = (await res.json()) as { alerts?: MemoAlertItem[] };
        const list = data.alerts ?? [];
        setMemos(list);
        if (list.length === 0) {
          setMemoError(
            isAr
              ? "لم يتم العثور على معاملات حديثة لهذه المحفظة على Horizon أو المحفظة غير مفعّلة بعد."
              : "No recent transactions found for this wallet on Horizon or account not yet active."
          );
        }
      }
    } catch {
      setMemoError(
        isAr ? "حدث خطأ أثناء الاتصال بـ /api/memo-guard." : "Error connecting to /api/memo-guard."
      );
      setMemos([]);
    } finally {
      setLoadingMemos(false);
    }
  }

  function handleEvidenceFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) {
      setEvidenceFileName(null);
      setEvidencePreviewUrl(null);
      return;
    }
    setEvidenceFileName(file.name);
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setEvidencePreviewUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  }

  function handleSaveReport(e: React.FormEvent) {
    e.preventDefault();
    if (!suspectTarget.trim() || !summary.trim()) {
      setReportMsg(
        isAr
          ? "يرجى إدخال المحفظة أو الرابط المشتبه به وملخص الواقعة."
          : "Please enter suspect target and summary."
      );
      return;
    }

    const cleanTarget = suspectTarget.trim();
    const reporterKey = getActiveReporterKey();
    const reportId = `TM-${Date.now().toString().slice(-6)}`;

    const existingItem = flaggedRegistry.find(
      (item) => item.target.toLowerCase() === cleanTarget.toLowerCase()
    );
    const isAlreadyReportedBySameUser = existingItem
      ? existingItem.reporterKeys.includes(reporterKey)
      : false;

    const created: TheftEvidenceReport = {
      reportId,
      reporterUsername: user?.username || "guest_preview",
      reporterUid: user?.uid || "preview-session",
      incidentDate,
      suspectWalletOrUrl: cleanTarget,
      txHash: txHash.trim() || undefined,
      summary: summary.trim(),
      createdAt: new Date().toLocaleString(isAr ? "ar-EG" : "en-US"),
    };

    setFlaggedRegistry((prev) => {
      const idx = prev.findIndex(
        (item) => item.target.toLowerCase() === cleanTarget.toLowerCase()
      );
      if (idx >= 0) {
        const updated = [...prev];
        const keysSet = new Set(updated[idx].reporterKeys);
        const isFirstTimeForThisUser = !keysSet.has(reporterKey);
        keysSet.add(reporterKey);

        updated[idx] = {
          ...updated[idx],
          reportersCount: isFirstTimeForThisUser
            ? updated[idx].reportersCount + 1
            : updated[idx].reportersCount,
          reporterKeys: Array.from(keysSet),
          safetyScore: isFirstTimeForThisUser
            ? Math.max(2, updated[idx].safetyScore - 4)
            : updated[idx].safetyScore,
          reasonAr: isFirstTimeForThisUser ? updated[idx].reasonAr : summary.trim(),
          reasonEn: isFirstTimeForThisUser ? updated[idx].reasonEn : summary.trim(),
          riskLevel: "malicious",
          lastUpdated: new Date().toISOString().slice(0, 10),
        };
        return updated;
      }

      const newEntry: FlaggedRegistryItem = {
        id: `FLG-${Date.now().toString().slice(-4)}`,
        target: cleanTarget,
        targetType: suspectType,
        reportersCount: 1,
        reporterKeys: [reporterKey],
        safetyScore: 22,
        riskLevel: "malicious",
        reasonAr: summary.trim(),
        reasonEn: summary.trim(),
        lastUpdated: new Date().toISOString().slice(0, 10),
      };
      return [newEntry, ...prev];
    });

    void fetch("/api/reports", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        targetType: suspectType,
        suspectWalletOrUrl: cleanTarget,
        incidentDate,
        txHash: txHash.trim() || undefined,
        summary: summary.trim(),
        reporterUsername: user?.username || "guest_preview",
        reporterUid: user?.uid || "preview-session",
        authToken: user?.accessToken,
      }),
    }).catch(() => {
      // الإبقاء على التحديث الفوري في الواجهة
    });

    setReports((prev) => [created, ...prev]);
    setSuspectTarget("");
    setTxHash("");
    setSummary("");
    setEvidenceFileName(null);
    setEvidencePreviewUrl(null);
    setReportMsg(
      isAlreadyReportedBySameUser
        ? isAr
          ? `تم تحديث بلاغك (${reportId}) لنفس الهدف دون احتسابك مبلّغاً مكرراً.`
          : `Your report (${reportId}) was updated for this target without duplicating your reporter count.`
        : isAr
          ? `تم تسجيل البلاغ ${reportId} وإضافته فوراً إلى سجل المحافظ المبلغ عنها.`
          : `Report ${reportId} recorded and added to the flagged registry immediately.`
    );
  }

  async function handleCopyReportSummary(rep: TheftEvidenceReport) {
    const text = [
      `TrustMesh Evidence Report: ${rep.reportId}`,
      `Date: ${rep.incidentDate}`,
      `Target: ${rep.suspectWalletOrUrl}`,
      rep.txHash ? `Tx Hash: ${rep.txHash}` : null,
      evidenceFileName ? `Screenshot attached: ${evidenceFileName}` : null,
      `Summary: ${rep.summary}`,
    ]
      .filter(Boolean)
      .join("\n");

    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(rep.reportId);
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      // تجاهل
    }
  }

  function handleSaveSettings(e: React.FormEvent) {
    e.preventDefault();
    setSettingsSavedMsg(
      isAr ? "تم حفظ تفضيلات الواجهة بنجاح." : "Workspace preferences updated."
    );
  }

  function handleContactSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!contactName.trim() || !contactMessage.trim()) {
      setContactSentMsg(
        isAr ? "يرجى كتابة الاسم والرسالة قبل الإرسال." : "Please provide your name and message."
      );
      return;
    }
    setContactSentMsg(
      isAr
        ? "تم تسجيل رسالتك في نموذج التواصل بنجاح."
        : "Message logged in workspace form."
    );
    setContactMessage("");
  }

  function getRiskPill(level: RiskLevel) {
    if (level === "safe") {
      return {
        bg: "rgba(16, 185, 129, 0.16)",
        fg: isDark ? "#34d399" : "#047857",
        label: isAr ? "المعاملة آمنة مبدئياً" : "LIKELY SAFE",
      };
    }
    if (level === "suspicious") {
      return {
        bg: "rgba(245, 158, 11, 0.18)",
        fg: isDark ? "#fbbf24" : "#b45309",
        label: isAr ? "تحذير — تحقق قبل التنفيذ" : "CAUTION — VERIFY FIRST",
      };
    }
    if (level === "malicious") {
      return {
        bg: "rgba(239, 68, 68, 0.18)",
        fg: isDark ? "#f87171" : "#b91c1c",
        label: isAr ? "غير آمن — خطر مرتفع" : "UNSAFE — HIGH RISK",
      };
    }
    return {
      bg: "rgba(148, 163, 184, 0.18)",
      fg: palette.muted,
      label: isAr ? "غير معروف" : "UNKNOWN",
    };
  }

  const displayedMemos = onlySuspicious
    ? memos.filter((m) => Boolean(m.suspiciousReason))
    : memos;

  const filteredRegistry = flaggedRegistry.filter((item) => {
    const matchesType = registryFilter === "all" || item.targetType === registryFilter;
    const q = registryQuery.trim().toLowerCase();
    const matchesQuery =
      !q ||
      item.target.toLowerCase().includes(q) ||
      item.reasonAr.toLowerCase().includes(q) ||
      item.reasonEn.toLowerCase().includes(q);
    return matchesType && matchesQuery;
  });

  const totalReportersInRegistry = flaggedRegistry.reduce(
    (sum, item) => sum + item.reportersCount,
    0
  );

  return (
    <div
      dir={isAr ? "rtl" : "ltr"}
      style={{
        minHeight: "100vh",
        width: "100%",
        overflowX: "clip",
        backgroundColor: palette.pageBg,
        color: palette.text,
        fontFamily: "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif",
        padding: "16px 12px 56px",
        boxSizing: "border-box",
        transition: "background-color 0.2s ease, color 0.2s ease",
      }}
    >
      <div
        style={{
          maxWidth: "1080px",
          width: "100%",
          margin: "0 auto",
          display: "grid",
          gap: "14px",
          minWidth: 0,
        }}
      >
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: "8px",
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "8px",
              fontSize: "12px",
              color: palette.muted,
            }}
          >
            <span
              style={{
                width: "8px",
                height: "8px",
                borderRadius: "999px",
                backgroundColor: "#10b981",
                display: "inline-block",
                flexShrink: 0,
              }}
            />
            <span>{t.topStatus}</span>
          </div>

          <div style={{ display: "flex", gap: "8px", alignItems: "center", flexWrap: "wrap" }}>
            <button
              type="button"
              onClick={toggleTheme}
              style={{
                minHeight: "40px",
                padding: "8px 14px",
                borderRadius: "999px",
                border: `1px solid ${palette.border}`,
                backgroundColor: palette.cardBg,
                color: palette.text,
                fontSize: "13px",
                fontWeight: 600,
                cursor: "pointer",
              }}
            >
              {t.darkBtn}
            </button>
            <button
              type="button"
              onClick={toggleLang}
              style={{
                minHeight: "40px",
                padding: "8px 14px",
                borderRadius: "999px",
                border: `1px solid ${palette.border}`,
                backgroundColor: palette.cardBg,
                color: palette.text,
                fontSize: "13px",
                fontWeight: 600,
                cursor: "pointer",
              }}
            >
              {t.langBtn}
            </button>
          </div>
        </div>

        <header
          style={{
            background: palette.heroGrad,
            color: "#ffffff",
            borderRadius: "20px",
            padding: "22px",
            border: "1px solid rgba(255,255,255,0.14)",
            boxShadow: isDark
              ? "0 20px 44px rgba(0, 0, 0, 0.48)"
              : "0 16px 36px rgba(15, 23, 42, 0.14)",
            display: "grid",
            gap: "14px",
            minWidth: 0,
          }}
        >
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "flex-start",
              gap: "10px",
              flexWrap: "wrap",
            }}
          >
            <div style={{ maxWidth: "760px", minWidth: 0 }}>
              <div
                style={{
                  fontSize: "11px",
                  letterSpacing: "0.06em",
                  fontWeight: 700,
                  color: "#7dd3fc",
                  textTransform: "uppercase",
                }}
              >
                {t.brandSub}
              </div>
              <h1 style={{ margin: "6px 0 6px", fontSize: "22px", fontWeight: 800, lineHeight: 1.3 }}>
                {t.title}
              </h1>
              <p style={{ margin: 0, fontSize: "13px", color: "#e2e8f0", lineHeight: 1.65 }}>
                {t.subtitle}
              </p>
            </div>

            <div
              style={{
                padding: "7px 12px",
                borderRadius: "10px",
                backgroundColor: "rgba(255,255,255,0.12)",
                border: "1px solid rgba(255,255,255,0.18)",
                fontSize: "12px",
                fontWeight: 700,
              }}
            >
              {t.zeroPass}
            </div>
          </div>

          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))",
              gap: "10px",
            }}
          >
            <div
              style={{
                backgroundColor: "rgba(15, 23, 42, 0.48)",
                borderRadius: "12px",
                padding: "11px 13px",
                border: "1px solid rgba(255,255,255,0.12)",
                minWidth: 0,
              }}
            >
              <div style={{ fontSize: "11px", color: "#94a3b8" }}>
                {isAr ? "حالة الهوية" : "Identity Status"}
              </div>
              <div style={{ fontSize: "14px", fontWeight: 700, marginTop: "3px", overflowWrap: "anywhere" }}>
                {user ? `@${user.username}` : isAr ? "وضع استعراض" : "Preview Mode"}
              </div>
            </div>

            <div
              style={{
                backgroundColor: "rgba(15, 23, 42, 0.48)",
                borderRadius: "12px",
                padding: "11px 13px",
                border: "1px solid rgba(255,255,255,0.12)",
                minWidth: 0,
              }}
            >
              <div style={{ fontSize: "11px", color: "#94a3b8" }}>
                {isAr ? "إجمالي المبلّغين" : "Total Reporters"}
              </div>
              <div style={{ fontSize: "14px", fontWeight: 700, marginTop: "3px" }}>
                {totalReportersInRegistry} {isAr ? "رائد" : "Reporters"}
              </div>
            </div>

            <div
              style={{
                backgroundColor: "rgba(15, 23, 42, 0.48)",
                borderRadius: "12px",
                padding: "11px 13px",
                border: "1px solid rgba(255,255,255,0.12)",
                minWidth: 0,
              }}
            >
              <div style={{ fontSize: "11px", color: "#94a3b8" }}>
                {isAr ? "الأهداف المبلغ عنها" : "Flagged Targets"}
              </div>
              <div style={{ fontSize: "14px", fontWeight: 700, marginTop: "3px" }}>
                {flaggedRegistry.length} {isAr ? "عنصر" : "Items"}
              </div>
            </div>

            <div
              style={{
                backgroundColor: "rgba(15, 23, 42, 0.48)",
                borderRadius: "12px",
                padding: "11px 13px",
                border: "1px solid rgba(255,255,255,0.12)",
                minWidth: 0,
              }}
            >
              <div style={{ fontSize: "11px", color: "#94a3b8" }}>
                {isAr ? "فحوصات الجلسة" : "Session Checks"}
              </div>
              <div style={{ fontSize: "14px", fontWeight: 700, marginTop: "3px" }}>
                {scanHistory.length} {isAr ? "فحص" : "Checks"}
              </div>
            </div>
          </div>
        </header>

        <PiAuthGate user={user} onUserChange={setUser} lang={lang} theme={theme} />

        <nav
          aria-label="Primary sections"
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(135px, 1fr))",
            gap: "8px",
            backgroundColor: palette.cardBg,
            padding: "10px",
            borderRadius: "16px",
            border: `1px solid ${palette.border}`,
          }}
        >
          {(Object.keys(t.nav) as NavSection[]).map((key) => {
            const active = section === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => setSection(key)}
                style={{
                  minHeight: "44px",
                  padding: "10px 12px",
                  borderRadius: "11px",
                  border: active ? `1px solid ${palette.accent}` : `1px solid ${palette.border}`,
                  backgroundColor: active ? palette.accentBg : palette.cardSoft,
                  color: active ? palette.accent : palette.text,
                  fontWeight: active ? 700 : 600,
                  fontSize: "13px",
                  cursor: "pointer",
                  textAlign: "center",
                }}
              >
                {t.nav[key]}
              </button>
            );
          })}
        </nav>

        {section === "scanner" && (
          <section
            style={{
              backgroundColor: palette.cardBg,
              border: `1px solid ${palette.border}`,
              borderRadius: "18px",
              padding: "20px",
              display: "grid",
              gap: "16px",
            }}
          >
            <div>
              <h2 style={{ margin: "0 0 6px", fontSize: "18px", fontWeight: 700 }}>
                {isAr ? "فحص المعاملة والمحفظة والـ Memo" : "Transaction, Wallet & Memo Check"}
              </h2>
              <p style={{ margin: 0, fontSize: "13px", color: palette.muted }}>
                {isAr
                  ? "أدخل عنوان المحفظة أو الرابط ونص الـ Memo للتحقق الحي قبل إرسال أي معاملة."
                  : "Enter a wallet address or URL and Memo text for live verification before sending."}
              </p>
            </div>

            <form onSubmit={handleCheckSubmit} style={{ display: "grid", gap: "12px" }}>
              <div>
                <label style={{ display: "block", fontSize: "13px", fontWeight: 600, marginBottom: "6px" }}>
                  {isAr ? "عنوان المحفظة أو الرابط" : "Wallet Address or URL"}
                </label>
                <input
                  type="text"
                  value={targetInput}
                  onChange={(e) => setTargetInput(e.target.value)}
                  placeholder="G... or https://..."
                  style={inputStyle}
                />
              </div>

              <div>
                <label style={{ display: "block", fontSize: "13px", fontWeight: 600, marginBottom: "6px" }}>
                  {isAr ? "نص Memo (اختياري)" : "Memo Text (Optional)"}
                </label>
                <input
                  type="text"
                  value={memoInput}
                  onChange={(e) => setMemoInput(e.target.value)}
                  placeholder={isAr ? "مثال: سداد فاتورة أو ملاحظة تحويل" : "e.g. invoice payment or note"}
                  style={inputStyle}
                />
              </div>

              <button
                type="submit"
                disabled={scanning}
                style={{
                  minHeight: "44px",
                  padding: "11px 18px",
                  borderRadius: "11px",
                  border: "none",
                  backgroundColor: palette.accent,
                  color: isDark ? "#06101d" : "#ffffff",
                  fontWeight: 700,
                  fontSize: "14px",
                  cursor: scanning ? "not-allowed" : "pointer",
                  width: "fit-content",
                }}
              >
                {scanning
                  ? isAr
                    ? "جاري الفحص الحي..."
                    : "Scanning..."
                  : isAr
                    ? "فحص حي الآن"
                    : "Run Live Check"}
              </button>
            </form>

            {scanStatus && (
              <div
                style={{
                  fontSize: "12px",
                  color: palette.muted,
                  backgroundColor: palette.cardSoft,
                  border: `1px solid ${palette.border}`,
                  borderRadius: "10px",
                  padding: "10px 12px",
                }}
              >
                {scanStatus}
              </div>
            )}

            {scanResult && (
              <div
                style={{
                  backgroundColor: palette.cardSoft,
                  border: `1px solid ${palette.border}`,
                  borderRadius: "14px",
                  padding: "16px",
                  display: "grid",
                  gap: "10px",
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "8px" }}>
                  <strong style={{ fontSize: "15px", overflowWrap: "anywhere" }}>{scanResult.target}</strong>
                  <span
                    style={{
                      padding: "4px 10px",
                      borderRadius: "999px",
                      fontSize: "12px",
                      fontWeight: 700,
                      backgroundColor: getRiskPill(scanResult.riskLevel).bg,
                      color: getRiskPill(scanResult.riskLevel).fg,
                    }}
                  >
                    {getRiskPill(scanResult.riskLevel).label}
                  </span>
                </div>

                <div style={{ display: "flex", gap: "16px", flexWrap: "wrap", fontSize: "13px", color: palette.muted }}>
                  <span>
                    {isAr ? "مؤشر الأمان:" : "Safety Score:"}{" "}
                    <strong style={{ color: palette.text }}>{scanSafetyScore ?? 0}/100</strong>
                  </span>
                  <span>
                    {isAr ? "درجة الخطورة:" : "Risk Score:"}{" "}
                    <strong style={{ color: palette.text }}>{scanResult.score}/100</strong>
                  </span>
                  <span>
                    {isAr ? "البلاغات المطابقة:" : "Matched Reporters:"}{" "}
                    <strong style={{ color: palette.text }}>{scanReportersCount}</strong>
                  </span>
                </div>

                <ul style={{ margin: 0, paddingInlineStart: "18px", display: "grid", gap: "4px", fontSize: "13px" }}>
                  {scanResult.reasons.map((r, i) => (
                    <li key={i}>{r}</li>
                  ))}
                </ul>

                {scanChainMeta && (
                  <div style={{ fontSize: "12px", color: palette.muted, borderTop: `1px solid ${palette.border}`, paddingTop: "8px" }}>
                    {isAr
                      ? `حالة الشبكة: ${scanChainMeta.existsOnChain ? "المحفظة موجودة على السلسلة" : "غير مؤكدة على السلسلة"} • معاملات حديثة: ${scanChainMeta.recentTxCount}`
                      : `Chain Status: ${scanChainMeta.existsOnChain ? "Exists on-chain" : "Unconfirmed on-chain"} • Recent Tx: ${scanChainMeta.recentTxCount}`}
                  </div>
                )}
              </div>
            )}
          </section>
        )}

        {section === "phishing" && (
          <section
            style={{
              backgroundColor: palette.cardBg,
              border: `1px solid ${palette.border}`,
              borderRadius: "18px",
              padding: "20px",
              display: "grid",
              gap: "14px",
            }}
          >
            <h2 style={{ margin: 0, fontSize: "18px", fontWeight: 700 }}>
              {isAr ? "حارس كشف روابط وصفحات التصيد" : "Phishing & Lookalike Domain Guard"}
            </h2>
            <div style={{ display: "flex", gap: "10px", flexWrap: "wrap" }}>
              <input
                type="text"
                value={phishingInput}
                onChange={(e) => setPhishingInput(e.target.value)}
                placeholder="https://example-login.com"
                style={{ ...inputStyle, flex: "1 1 260px" }}
              />
              <button
                type="button"
                onClick={() => setPhishingReport(analyzeDomainSpoof(phishingInput, isAr))}
                style={{
                  minHeight: "44px",
                  padding: "10px 18px",
                  borderRadius: "11px",
                  border: "none",
                  backgroundColor: palette.accent,
                  color: isDark ? "#06101d" : "#ffffff",
                  fontWeight: 700,
                  cursor: "pointer",
                }}
              >
                {isAr ? "تحليل الرابط" : "Analyze Link"}
              </button>
            </div>

            {phishingReport && (
              <div
                style={{
                  backgroundColor: palette.cardSoft,
                  border: `1px solid ${palette.border}`,
                  borderRadius: "12px",
                  padding: "14px",
                  display: "grid",
                  gap: "8px",
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "8px" }}>
                  <strong>{phishingReport.domain}</strong>
                  <span
                    style={{
                      padding: "4px 10px",
                      borderRadius: "999px",
                      fontSize: "12px",
                      fontWeight: 700,
                      backgroundColor: getRiskPill(phishingReport.verdict).bg,
                      color: getRiskPill(phishingReport.verdict).fg,
                    }}
                  >
                    {getRiskPill(phishingReport.verdict).label}
                  </span>
                </div>
                <div style={{ fontSize: "13px", color: palette.muted }}>
                  {isAr ? "مؤشر الأمان:" : "Safety Score:"}{" "}
                  <strong style={{ color: palette.text }}>{phishingReport.safetyScore}/100</strong>
                </div>
                <ul style={{ margin: 0, paddingInlineStart: "18px", fontSize: "13px" }}>
                  {phishingReport.findings.map((f, idx) => (
                    <li key={idx}>{f}</li>
                  ))}
                </ul>
              </div>
            )}
          </section>
        )}

        {section === "memos" && (
          <section
            style={{
              backgroundColor: palette.cardBg,
              border: `1px solid ${palette.border}`,
              borderRadius: "18px",
              padding: "20px",
              display: "grid",
              gap: "14px",
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "10px" }}>
              <h2 style={{ margin: 0, fontSize: "18px", fontWeight: 700 }}>
                {isAr ? "فحص تنبيهات Memo الحي من الشبكة" : "Live Chain Memo Anomaly Monitor"}
              </h2>
              <label style={{ display: "flex", alignItems: "center", gap: "6px", fontSize: "13px", cursor: "pointer" }}>
                <input
                  type="checkbox"
                  checked={onlySuspicious}
                  onChange={(e) => setOnlySuspicious(e.target.checked)}
                />
                {isAr ? "إظهار التنبيهات المشبوهة فقط" : "Show suspicious only"}
              </label>
            </div>

            <form onSubmit={handleFetchWalletMemos} style={{ display: "flex", gap: "10px", flexWrap: "wrap" }}>
              <input
                type="text"
                value={memoWalletInput}
                onChange={(e) => setMemoWalletInput(e.target.value)}
                placeholder={isAr ? "أدخل عنوان محفظة Pi (G...)" : "Enter Pi wallet address (G...)"}
                style={{ ...inputStyle, flex: "1 1 260px" }}
              />
              <button
                type="submit"
                disabled={loadingMemos}
                style={{
                  minHeight: "44px",
                  padding: "10px 18px",
                  borderRadius: "11px",
                  border: "none",
                  backgroundColor: palette.accent,
                  color: isDark ? "#06101d" : "#ffffff",
                  fontWeight: 700,
                  cursor: loadingMemos ? "not-allowed" : "pointer",
                }}
              >
                {loadingMemos
                  ? isAr
                    ? "جاري الجلب..."
                    : "Fetching..."
                  : isAr
                    ? "جلب معاملات المحفظة"
                    : "Fetch Wallet Memos"}
              </button>
            </form>

            {memoError && (
              <div
                style={{
                  fontSize: "13px",
                  color: palette.muted,
                  backgroundColor: palette.cardSoft,
                  border: `1px solid ${palette.border}`,
                  borderRadius: "10px",
                  padding: "10px 12px",
                }}
              >
                {memoError}
              </div>
            )}

            <div style={{ display: "grid", gap: "10px" }}>
              {displayedMemos.map((m) => (
                <div
                  key={m.txId}
                  style={{
                    backgroundColor: palette.cardSoft,
                    border: `1px solid ${palette.border}`,
                    borderRadius: "12px",
                    padding: "14px",
                    display: "grid",
                    gap: "6px",
                  }}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: "8px", fontSize: "13px" }}>
                    <strong style={{ overflowWrap: "anywhere" }}>{m.txId}</strong>
                    <span style={{ color: palette.muted }}>{m.createdAt}</span>
                  </div>
                  <div style={{ fontSize: "13px", overflowWrap: "anywhere" }}>
                    <strong>Memo:</strong> {m.memo || (isAr ? "(بدون Memo)" : "(No Memo)")}
                  </div>
                  <div style={{ fontSize: "12px", color: palette.muted, overflowWrap: "anywhere" }}>
                    {isAr ? "من:" : "From:"} {m.fromAccount} • {m.amount}
                  </div>
                  {m.suspiciousReason && (
                    <div style={{ fontSize: "12px", color: isDark ? "#fbbf24" : "#b45309", fontWeight: 600 }}>
                      {m.suspiciousReason}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </section>
        )}

        {section === "reports" && (
          <section
            style={{
              backgroundColor: palette.cardBg,
              border: `1px solid ${palette.border}`,
              borderRadius: "18px",
              padding: "20px",
              display: "grid",
              gap: "18px",
            }}
          >
            <div>
              <h2 style={{ margin: "0 0 6px", fontSize: "18px", fontWeight: 700 }}>
                {isAr ? "تسجيل بلاغ وسجل المحافظ المبلغ عنها" : "Submit Evidence & Flagged Registry"}
              </h2>
              <p style={{ margin: 0, fontSize: "13px", color: palette.muted }}>
                {isAr
                  ? "أضف بلاغاً موثقاً حول محفظة أو رابط مشبوه لتحديث السجل الحي."
                  : "Submit an evidence report for a suspicious wallet or URL to update the live registry."}
              </p>
            </div>

            <form onSubmit={handleSaveReport} style={{ display: "grid", gap: "12px" }}>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: "10px" }}>
                <div>
                  <label style={{ display: "block", fontSize: "13px", fontWeight: 600, marginBottom: "6px" }}>
                    {isAr ? "نوع الهدف" : "Target Type"}
                  </label>
                  <select
                    value={suspectType}
                    onChange={(e) => setSuspectType(e.target.value as "wallet" | "url")}
                    style={inputStyle}
                  >
                    <option value="wallet">{isAr ? "عنوان محفظة" : "Wallet Address"}</option>
                    <option value="url">{isAr ? "رابط / نطاق" : "URL / Domain"}</option>
                  </select>
                </div>

                <div>
                  <label style={{ display: "block", fontSize: "13px", fontWeight: 600, marginBottom: "6px" }}>
                    {isAr ? "تاريخ الواقعة" : "Incident Date"}
                  </label>
                  <input
                    type="date"
                    value={incidentDate}
                    onChange={(e) => setIncidentDate(e.target.value)}
                    style={inputStyle}
                  />
                </div>
              </div>

              <div>
                <label style={{ display: "block", fontSize: "13px", fontWeight: 600, marginBottom: "6px" }}>
                  {isAr ? "المحفظة أو الرابط المشتبه به" : "Suspect Wallet or URL"}
                </label>
                <input
                  type="text"
                  value={suspectTarget}
                  onChange={(e) => setSuspectTarget(e.target.value)}
                  placeholder="G... or https://..."
                  style={inputStyle}
                />
              </div>

              <div>
                <label style={{ display: "block", fontSize: "13px", fontWeight: 600, marginBottom: "6px" }}>
                  {isAr ? "رقم المعاملة / Tx Hash (اختياري)" : "Transaction Hash (Optional)"}
                </label>
                <input
                  type="text"
                  value={txHash}
                  onChange={(e) => setTxHash(e.target.value)}
                  style={inputStyle}
                />
              </div>

              <div>
                <label style={{ display: "block", fontSize: "13px", fontWeight: 600, marginBottom: "6px" }}>
                  {isAr ? "ملخص الواقعة" : "Incident Summary"}
                </label>
                <textarea
                  rows={3}
                  value={summary}
                  onChange={(e) => setSummary(e.target.value)}
                  style={inputStyle}
                />
              </div>

              <div>
                <label style={{ display: "block", fontSize: "13px", fontWeight: 600, marginBottom: "6px" }}>
                  {isAr ? "لقطة شاشة إثبات (اختياري)" : "Evidence Screenshot (Optional)"}
                </label>
                <input type="file" accept="image/*" onChange={handleEvidenceFileChange} />
                {evidenceFileName && (
                  <div style={{ fontSize: "12px", color: palette.muted, marginTop: "4px" }}>
                    {evidenceFileName}
                  </div>
                )}
                {evidencePreviewUrl && (
                  <img
                    src={evidencePreviewUrl}
                    alt="Evidence preview"
                    style={{ maxHeight: "140px", borderRadius: "8px", marginTop: "8px" }}
                  />
                )}
              </div>

              <button
                type="submit"
                style={{
                  minHeight: "44px",
                  padding: "10px 18px",
                  borderRadius: "11px",
                  border: "none",
                  backgroundColor: palette.accent,
                  color: isDark ? "#06101d" : "#ffffff",
                  fontWeight: 700,
                  cursor: "pointer",
                  width: "fit-content",
                }}
              >
                {isAr ? "حفظ البلاغ" : "Submit Report"}
              </button>
            </form>

            {reportMsg && (
              <div
                style={{
                  fontSize: "13px",
                  backgroundColor: palette.cardSoft,
                  border: `1px solid ${palette.border}`,
                  borderRadius: "10px",
                  padding: "10px 12px",
                }}
              >
                {reportMsg}
              </div>
            )}

            <div style={{ display: "grid", gap: "10px" }}>
              <div style={{ display: "flex", gap: "10px", flexWrap: "wrap" }}>
                <input
                  type="text"
                  value={registryQuery}
                  onChange={(e) => setRegistryQuery(e.target.value)}
                  placeholder={isAr ? "بحث في السجل..." : "Search registry..."}
                  style={{ ...inputStyle, flex: "1 1 220px" }}
                />
                <select
                  value={registryFilter}
                  onChange={(e) => setRegistryFilter(e.target.value as "all" | "wallet" | "url")}
                  style={{ ...inputStyle, width: "auto" }}
                >
                  <option value="all">{isAr ? "الكل" : "All"}</option>
                  <option value="wallet">{isAr ? "محافظ" : "Wallets"}</option>
                  <option value="url">{isAr ? "روابط" : "URLs"}</option>
                </select>
              </div>

              {filteredRegistry.length === 0 ? (
                <div
                  style={{
                    backgroundColor: palette.cardSoft,
                    border: `1px solid ${palette.border}`,
                    borderRadius: "12px",
                    padding: "14px",
                    fontSize: "13px",
                    color: palette.muted,
                  }}
                >
                  {isAr
                    ? "لا توجد أهداف مبلغ عنها في السجل الحي بعد. أضف أول بلاغ من النموذج بالأعلى."
                    : "No flagged targets in the live registry yet. Submit the first report above."}
                </div>
              ) : (
                filteredRegistry.map((item) => (
                  <div
                    key={item.id}
                    style={{
                      backgroundColor: palette.cardSoft,
                      border: `1px solid ${palette.border}`,
                      borderRadius: "12px",
                      padding: "12px 14px",
                      display: "grid",
                      gap: "4px",
                    }}
                  >
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "8px" }}>
                      <strong style={{ fontSize: "14px", overflowWrap: "anywhere" }}>{item.target}</strong>
                      <span style={{ fontSize: "12px", fontWeight: 700, color: palette.accent }}>
                        {item.reportersCount} {isAr ? "مبلّغ" : "reporters"} • {isAr ? "أمان" : "Safety"} {item.safetyScore}%
                      </span>
                    </div>
                    <div style={{ fontSize: "13px", color: palette.muted }}>
                      {isAr ? item.reasonAr : item.reasonEn}
                    </div>
                  </div>
                ))
              )}
            </div>

            {reports.length > 0 && (
              <div style={{ display: "grid", gap: "8px" }}>
                <strong style={{ fontSize: "14px" }}>
                  {isAr ? "البلاغات المسجلة في هذه الجلسة" : "Session Submitted Reports"}
                </strong>
                {reports.map((rep) => (
                  <div
                    key={rep.reportId}
                    style={{
                      backgroundColor: palette.cardSoft,
                      border: `1px solid ${palette.border}`,
                      borderRadius: "12px",
                      padding: "12px",
                      display: "grid",
                      gap: "6px",
                    }}
                  >
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                      <strong style={{ fontSize: "13px", overflowWrap: "anywhere" }}>
                        {rep.reportId} — {rep.suspectWalletOrUrl}
                      </strong>
                      <button
                        type="button"
                        onClick={() => void handleCopyReportSummary(rep)}
                        style={{
                          padding: "6px 10px",
                          borderRadius: "8px",
                          border: `1px solid ${palette.border}`,
                          backgroundColor: palette.cardBg,
                          color: palette.text,
                          fontSize: "12px",
                          cursor: "pointer",
                        }}
                      >
                        {copiedId === rep.reportId
                          ? isAr
                            ? "تم النسخ"
                            : "Copied"
                          : isAr
                            ? "نسخ الملخص"
                            : "Copy Summary"}
                      </button>
                    </div>
                    <div style={{ fontSize: "12px", color: palette.muted }}>{rep.summary}</div>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {section === "settings" && (
          <section
            style={{
              backgroundColor: palette.cardBg,
              border: `1px solid ${palette.border}`,
              borderRadius: "18px",
              padding: "20px",
              display: "grid",
              gap: "12px",
            }}
          >
            <h2 style={{ margin: 0, fontSize: "18px", fontWeight: 700 }}>
              {isAr ? "إعدادات الواجهة" : "Interface Settings"}
            </h2>
            <form onSubmit={handleSaveSettings} style={{ display: "grid", gap: "10px" }}>
              <label style={{ display: "flex", alignItems: "center", gap: "8px", fontSize: "13px", cursor: "pointer" }}>
                <input
                  type="checkbox"
                  checked={autoStrictWarning}
                  onChange={(e) => setAutoStrictWarning(e.target.checked)}
                />
                {isAr ? "تفعيل التنبيه المشدد للروابط المشبوهة" : "Enable strict warnings for suspicious links"}
              </label>
              <label style={{ display: "flex", alignItems: "center", gap: "8px", fontSize: "13px", cursor: "pointer" }}>
                <input
                  type="checkbox"
                  checked={showPreviewBadges}
                  onChange={(e) => setShowPreviewBadges(e.target.checked)}
                />
                {isAr ? "إظهار شارات حالة الوضع" : "Show mode status badges"}
              </label>
              <button
                type="submit"
                style={{
                  minHeight: "42px",
                  padding: "8px 16px",
                  borderRadius: "10px",
                  border: "none",
                  backgroundColor: palette.accent,
                  color: isDark ? "#06101d" : "#ffffff",
                  fontWeight: 700,
                  cursor: "pointer",
                  width: "fit-content",
                }}
              >
                {isAr ? "حفظ التفضيلات" : "Save Preferences"}
              </button>
            </form>
            {settingsSavedMsg && <div style={{ fontSize: "13px", color: palette.accent }}>{settingsSavedMsg}</div>}
          </section>
        )}

        {section === "privacy" && (
          <section
            style={{
              backgroundColor: palette.cardBg,
              border: `1px solid ${palette.border}`,
              borderRadius: "18px",
              padding: "20px",
              display: "grid",
              gap: "10px",
            }}
          >
            <h2 style={{ margin: 0, fontSize: "18px", fontWeight: 700 }}>
              {isAr ? "الخصوصية والأمان" : "Privacy & Security"}
            </h2>
            <p style={{ margin: 0, fontSize: "13px", color: palette.muted, lineHeight: 1.7 }}>
              {isAr
                ? "لا تطلب منصة TrustMesh أبداً عبارة الاسترداد (Passphrase) أو المفاتيح الخاصة بأي شكل من الأشكال. يقتصر تسجيل الدخول عبر Pi على صلاحية username للتحقق من هوية المبلّغ."
                : "TrustMesh never requests your Passphrase or private keys. Pi Sign-In uses username scope only to associate verified reports."}
            </p>
          </section>
        )}

        {section === "contact" && (
          <section
            style={{
              backgroundColor: palette.cardBg,
              border: `1px solid ${palette.border}`,
              borderRadius: "18px",
              padding: "20px",
              display: "grid",
              gap: "12px",
            }}
          >
            <h2 style={{ margin: 0, fontSize: "18px", fontWeight: 700 }}>
              {isAr ? "تواصل معنا" : "Contact Us"}
            </h2>
            <form onSubmit={handleContactSubmit} style={{ display: "grid", gap: "10px" }}>
              <input
                type="text"
                value={contactName}
                onChange={(e) => setContactName(e.target.value)}
                placeholder={isAr ? "الاسم" : "Your Name"}
                style={inputStyle}
              />
              <input
                type="email"
                value={contactEmail}
                onChange={(e) => setContactEmail(e.target.value)}
                placeholder={isAr ? "البريد الإلكتروني (اختياري)" : "Email (Optional)"}
                style={inputStyle}
              />
              <select
                value={contactTopic}
                onChange={(e) => setContactTopic(e.target.value)}
                style={inputStyle}
              >
                <option value="security-feedback">{isAr ? "ملاحظات أمنية" : "Security Feedback"}</option>
                <option value="false-positive">{isAr ? "اعتراض على تصنيف خاطئ" : "False Positive Review"}</option>
                <option value="general">{isAr ? "استفسار عام" : "General Inquiry"}</option>
              </select>
              <textarea
                rows={3}
                value={contactMessage}
                onChange={(e) => setContactMessage(e.target.value)}
                placeholder={isAr ? "اكتب رسالتك هنا..." : "Write your message..."}
                style={inputStyle}
              />
              <button
                type="submit"
                style={{
                  minHeight: "42px",
                  padding: "8px 16px",
                  borderRadius: "10px",
                  border: "none",
                  backgroundColor: palette.accent,
                  color: isDark ? "#06101d" : "#ffffff",
                  fontWeight: 700,
                  cursor: "pointer",
                  width: "fit-content",
                }}
              >
                {isAr ? "إرسال الرسالة" : "Send Message"}
              </button>
            </form>
            {contactSentMsg && <div style={{ fontSize: "13px", color: palette.accent }}>{contactSentMsg}</div>}
          </section>
        )}
      </div>
    </div>
  );
}
