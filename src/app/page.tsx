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

const INITIAL_FLAGGED_ITEMS: FlaggedRegistryItem[] = [
  {
    id: "FLG-101",
    target: "GCK7...49PQ",
    targetType: "wallet",
    reportersCount: 4,
    reporterKeys: ["seed-1", "seed-2", "seed-3", "seed-4"],
    safetyScore: 14,
    riskLevel: "malicious",
    reasonAr: "بلاغات متعددة عن إرسال تحويلات صغيرة مع روابط Memo احتيالية.",
    reasonEn: "Multiple reports of micro-transfers paired with phishing Memo links.",
    lastUpdated: "2026-12-08",
  },
  {
    id: "FLG-102",
    target: "https://pi-claim-bonus.example",
    targetType: "url",
    reportersCount: 7,
    reporterKeys: ["u1", "u2", "u3", "u4", "u5", "u6", "u7"],
    safetyScore: 6,
    riskLevel: "malicious",
    reasonAr: "نطاق يستخدم عبارات مطالبة مكافآت وهمية لاستدراج المستخدمين.",
    reasonEn: "Domain uses fake reward claim lures commonly seen in phishing.",
    lastUpdated: "2026-12-08",
  },
];

const SAMPLE_MEMOS: MemoAlertItem[] = [
  {
    txId: "tx_904182a",
    createdAt: "2026-12-08 09:15",
    fromAccount: "GCK7...49PQ",
    amount: "125.00 Pi",
    assetType: "native",
    memo: "Claim bonus reward at pi-verify-claim.example",
    suspiciousReason: "رابط خارجي مشبوه داخل حقل Memo يطلب مطالبة مكافأة",
  },
  {
    txId: "tx_904199c",
    createdAt: "2026-12-08 10:40",
    fromAccount: "GBD2...81LM",
    amount: "40.50 Pi",
    assetType: "native",
    memo: "سداد فاتورة كهرباء — رقم اشتراك #7742",
    suspiciousReason: null,
  },
];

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

  const [flaggedRegistry, setFlaggedRegistry] =
    useState<FlaggedRegistryItem[]>(INITIAL_FLAGGED_ITEMS);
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

  const [memos] = useState<MemoAlertItem[]>(SAMPLE_MEMOS);
  const [onlySuspicious, setOnlySuspicious] = useState(true);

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

    try {
      const res = await fetch("/api/scan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          target: rawTarget.trim() || rawMemo.trim(),
          memo: rawMemo.trim(),
          isAr,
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
            ? "تم التحقق عبر /api/scan (محرك التحليل + Horizon/RPC)"
            : "Verified via /api/scan (Engine + Horizon/RPC)"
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
      registry: flaggedRegistry.map((item) => ({
        target: item.target,
        reportersCount: item.reportersCount,
        safetyScore: item.safetyScore,
        reasonAr: item.reasonAr,
        reasonEn: item.reasonEn,
      })),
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
        ? "تم تسجيل رسالتك في نموذج التواصل بنجاح — سنربط الإرسال الخلفي في خطوة الربط."
        : "Message logged in workspace form — backend dispatch will be wired during integration."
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
              borderRadius: "16px",
              padding: "18px",
              display: "grid",
              gap: "14px",
              minWidth: 0,
            }}
          >
            <div>
              <h2 style={{ margin: 0, fontSize: "18px", fontWeight: 800 }}>
                {isAr
                  ? "فحص المعاملة والمحفظة والـ Memo قبل التنفيذ"
                  : "Pre-Transaction Wallet, Link & Memo Check"}
              </h2>
              <p style={{ margin: "5px 0 0", fontSize: "13px", color: palette.muted, lineHeight: 1.55 }}>
                {isAr
                  ? "أدخل محفظة أو رابطاً أو نص Memo للتحقق عبر السلسلة الحية وسجل البلاغات. الجمل العادية (مثل دفع فاتورة) لا تُصنّف خطيرة تلقائياً."
                  : "Enter a wallet, link, or Memo text to check via live chain data and registry reports. Normal memos (like paying a bill) are not flagged automatically."}
              </p>
            </div>

            <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", alignItems: "center" }}>
              <span style={{ fontSize: "12px", color: palette.muted }}>
                {isAr ? "سيناريوهات سريعة:" : "Quick scenarios:"}
              </span>
              <button
                type="button"
                onClick={() => {
                  setTargetInput("GBD2...81LM");
                  setMemoInput("سداد فاتورة كهرباء — رقم اشتراك #7742");
                  void executeCheck("GBD2...81LM", "سداد فاتورة كهرباء — رقم اشتراك #7742");
                }}
                style={{
                  minHeight: "34px",
                  padding: "5px 11px",
                  borderRadius: "8px",
                  border: `1px solid ${palette.border}`,
                  backgroundColor: palette.cardSoft,
                  color: palette.text,
                  fontSize: "12px",
                  cursor: "pointer",
                }}
              >
                {isAr ? "معاملة فاتورة عادية" : "Normal Bill Memo"}
              </button>
              <button
                type="button"
                onClick={() => {
                  setTargetInput("GCK7...49PQ");
                  setMemoInput("Claim bonus reward at pi-verify-claim.example");
                  void executeCheck("GCK7...49PQ", "Claim bonus reward at pi-verify-claim.example");
                }}
                style={{
                  minHeight: "34px",
                  padding: "5px 11px",
                  borderRadius: "8px",
                  border: `1px solid ${palette.border}`,
                  backgroundColor: palette.cardSoft,
                  color: palette.text,
                  fontSize: "12px",
                  cursor: "pointer",
                }}
              >
                {isAr ? "محفظة مبلغ عليها + رابط Memo" : "Flagged Wallet + Memo Link"}
              </button>
            </div>

            <form onSubmit={handleCheckSubmit} style={{ display: "grid", gap: "10px" }}>
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
                  gap: "10px",
                }}
              >
                <input
                  type="text"
                  value={targetInput}
                  onChange={(e) => setTargetInput(e.target.value)}
                  placeholder={
                    isAr
                      ? "عنوان المحفظة أو الرابط (مثال: GCK7...49PQ أو https://...)"
                      : "Wallet address or URL (e.g. GCK7...49PQ or https://...)"
                  }
                  style={inputStyle}
                />
                <input
                  type="text"
                  value={memoInput}
                  onChange={(e) => setMemoInput(e.target.value)}
                  placeholder={
                    isAr
                      ? "نص الـ Memo للمعاملة (اختياري)"
                      : "Transaction Memo text (optional)"
                  }
                  style={inputStyle}
                />
              </div>

              <button
                type="submit"
                disabled={scanning}
                style={{
                  minHeight: "46px",
                  padding: "12px 18px",
                  borderRadius: "11px",
                  border: "none",
                  backgroundColor: palette.accent,
                  color: isDark ? "#06101d" : "#ffffff",
                  fontWeight: 700,
                  fontSize: "14px",
                  cursor: scanning ? "not-allowed" : "pointer",
                }}
              >
                {scanning
                  ? isAr
                    ? "جاري التحقق..."
                    : "Checking..."
                  : isAr
                    ? "تحقق من المعاملة الآن"
                    : "Check Transaction Now"}
              </button>
            </form>

            {showPreviewBadges && scanStatus && (
              <div style={{ fontSize: "12px", color: palette.muted, overflowWrap: "anywhere" }}>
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
                  gap: "12px",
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
                  <div style={{ fontWeight: 700, fontSize: "14px", overflowWrap: "anywhere" }}>
                    {scanResult.target}
                  </div>
                  {(() => {
                    const badge = getRiskPill(scanResult.riskLevel);
                    return (
                      <span
                        style={{
                          backgroundColor: badge.bg,
                          color: badge.fg,
                          padding: "5px 12px",
                          borderRadius: "999px",
                          fontSize: "12px",
                          fontWeight: 800,
                        }}
                      >
                        {badge.label}
                      </span>
                    );
                  })()}
                </div>

                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))",
                    gap: "8px",
                  }}
                >
                  <div
                    style={{
                      padding: "10px 12px",
                      borderRadius: "10px",
                      border: `1px solid ${palette.border}`,
                      backgroundColor: palette.cardBg,
                    }}
                  >
                    <div style={{ fontSize: "11px", color: palette.muted }}>
                      {isAr ? "درجة الأمان" : "Safety Score"}
                    </div>
                    <div style={{ fontSize: "16px", fontWeight: 800, marginTop: "2px" }}>
                      {scanSafetyScore ?? Math.max(0, 100 - scanResult.score)} / 100
                    </div>
                  </div>

                  <div
                    style={{
                      padding: "10px 12px",
                      borderRadius: "10px",
                      border: `1px solid ${palette.border}`,
                      backgroundColor: palette.cardBg,
                    }}
                  >
                    <div style={{ fontSize: "11px", color: palette.muted }}>
                      {isAr ? "مؤشر الخطورة" : "Risk Score"}
                    </div>
                    <div style={{ fontSize: "16px", fontWeight: 800, marginTop: "2px" }}>
                      {scanResult.score} / 100
                    </div>
                  </div>

                  <div
                    style={{
                      padding: "10px 12px",
                      borderRadius: "10px",
                      border: `1px solid ${palette.border}`,
                      backgroundColor: palette.cardBg,
                    }}
                  >
                    <div style={{ fontSize: "11px", color: palette.muted }}>
                      {isAr ? "مبلّغون مطابقون" : "Matched Reporters"}
                    </div>
                    <div style={{ fontSize: "16px", fontWeight: 800, marginTop: "2px" }}>
                      {scanReportersCount} {isAr ? "رائد" : "Users"}
                    </div>
                  </div>
                </div>

                {scanChainMeta && (
                  <div
                    style={{
                      display: "flex",
                      flexWrap: "wrap",
                      gap: "8px",
                      fontSize: "12px",
                    }}
                  >
                    <span
                      style={{
                        padding: "4px 10px",
                        borderRadius: "8px",
                        backgroundColor: palette.cardBg,
                        border: `1px solid ${palette.border}`,
                      }}
                    >
                      Horizon:{" "}
                      {scanChainMeta.horizonReachable
                        ? isAr
                          ? "متصل"
                          : "Online"
                        : isAr
                          ? "غير متاح"
                          : "Offline"}
                    </span>
                    <span
                      style={{
                        padding: "4px 10px",
                        borderRadius: "8px",
                        backgroundColor: palette.cardBg,
                        border: `1px solid ${palette.border}`,
                      }}
                    >
                      RPC:{" "}
                      {scanChainMeta.rpcReachable
                        ? isAr
                          ? "متصل"
                          : "Online"
                        : isAr
                          ? "غير متاح"
                          : "Offline"}
                    </span>
                    <span
                      style={{
                        padding: "4px 10px",
                        borderRadius: "8px",
                        backgroundColor: palette.cardBg,
                        border: `1px solid ${palette.border}`,
                      }}
                    >
                      {isAr ? "حالة الحساب" : "On-Chain Account"}:{" "}
                      {scanChainMeta.existsOnChain
                        ? isAr
                          ? "نشط على السلسلة"
                          : "Active"
                        : isAr
                          ? "غير نشط/غير ممول"
                          : "Unfunded/Inactive"}
                    </span>
                  </div>
                )}

                <ul
                  style={{
                    margin: 0,
                    paddingInlineStart: "18px",
                    fontSize: "13px",
                    color: palette.muted,
                    lineHeight: 1.7,
                  }}
                >
                  {scanResult.reasons.map((reason, i) => (
                    <li key={i} style={{ overflowWrap: "anywhere" }}>
                      {reason}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </section>
        )}

        {section === "phishing" && (
          <section
            style={{
              backgroundColor: palette.cardBg,
              border: `1px solid ${palette.border}`,
              borderRadius: "16px",
              padding: "18px",
              display: "grid",
              gap: "14px",
              minWidth: 0,
            }}
          >
            <div>
              <h2 style={{ margin: 0, fontSize: "18px", fontWeight: 800 }}>
                {isAr
                  ? "حارس النطاقات وكشف الروابط المشابهة للتصيد"
                  : "Domain Spoof & Phishing Guard"}
              </h2>
              <p style={{ margin: "5px 0 0", fontSize: "13px", color: palette.muted, lineHeight: 1.55 }}>
                {isAr
                  ? "تحقق من اسم النطاق أو الرابط قبل فتحه داخل Pi Browser."
                  : "Check a domain or link for lookalike patterns before opening inside Pi Browser."}
              </p>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!phishingInput.trim()) return;
                setPhishingReport(analyzeDomainSpoof(phishingInput, isAr));
              }}
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
                gap: "10px",
              }}
            >
              <input
                type="text"
                value={phishingInput}
                onChange={(e) => setPhishingInput(e.target.value)}
                placeholder={
                  isAr
                    ? "مثال: https://pi-wallet-login.example"
                    : "e.g. https://pi-wallet-login.example"
                }
                style={inputStyle}
              />
              <button
                type="submit"
                style={{
                  minHeight: "46px",
                  padding: "12px 18px",
                  borderRadius: "11px",
                  border: "none",
                  backgroundColor: palette.accent,
                  color: isDark ? "#06101d" : "#ffffff",
                  fontWeight: 700,
                  fontSize: "14px",
                  cursor: "pointer",
                }}
              >
                {isAr ? "تحليل النطاق" : "Analyze Domain"}
              </button>
            </form>

            {phishingReport && (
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
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    flexWrap: "wrap",
                    gap: "8px",
                  }}
                >
                  <strong style={{ fontSize: "14px", overflowWrap: "anywhere" }}>
                    {phishingReport.domain}
                  </strong>
                  <span
                    style={{
                      backgroundColor: palette.cardBg,
                      border: `1px solid ${palette.border}`,
                      padding: "5px 12px",
                      borderRadius: "999px",
                      fontSize: "12px",
                      fontWeight: 700,
                    }}
                  >
                    {isAr ? "درجة الأمان" : "Safety"}: {phishingReport.safetyScore}/100 •{" "}
                    {isAr ? "الخطورة" : "Risk"}: {phishingReport.score}/100
                  </span>
                </div>
                <ul
                  style={{
                    margin: 0,
                    paddingInlineStart: "18px",
                    fontSize: "13px",
                    color: palette.muted,
                    lineHeight: 1.7,
                  }}
                >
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
              borderRadius: "16px",
              padding: "18px",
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
                gap: "10px",
              }}
            >
              <div>
                <h2 style={{ margin: 0, fontSize: "18px", fontWeight: 800 }}>
                  {isAr ? "مراقبة تنبيهات Memo" : "Memo Anomaly Monitor"}
                </h2>
                <p style={{ margin: "5px 0 0", fontSize: "13px", color: palette.muted }}>
                  {isAr
                    ? "التمييز بين المعاملات الطبيعية (مثل سداد الفواتير) والمعاملات التي تحوي روابط أو استدراجاً."
                    : "Distinguish normal memos (such as utility bills) from memos carrying links or phishing lures."}
                </p>
              </div>
              <label
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "8px",
                  fontSize: "13px",
                  minHeight: "36px",
                  cursor: "pointer",
                }}
              >
                <input
                  type="checkbox"
                  checked={onlySuspicious}
                  onChange={(e) => setOnlySuspicious(e.target.checked)}
                />
                {isAr ? "المشبوهة فقط" : "Suspicious only"}
              </label>
            </div>

            <div style={{ display: "grid", gap: "10px" }}>
              {displayedMemos.map((item) => (
                <div
                  key={item.txId}
                  style={{
                    backgroundColor: palette.cardSoft,
                    border: `1px solid ${
                      item.suspiciousReason ? "rgba(245, 158, 11, 0.45)" : palette.border
                    }`,
                    borderRadius: "13px",
                    padding: "14px",
                    display: "grid",
                    gap: "6px",
                    minWidth: 0,
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      fontSize: "13px",
                      fontWeight: 700,
                      flexWrap: "wrap",
                      gap: "6px",
                    }}
                  >
                    <span style={{ overflowWrap: "anywhere" }}>
                      {item.txId} • {item.amount}
                    </span>
                    <span style={{ color: palette.muted, fontWeight: 500 }}>{item.createdAt}</span>
                  </div>
                  <div style={{ fontSize: "13px", color: palette.muted, overflowWrap: "anywhere" }}>
                    {isAr ? "الحساب" : "From"}: <code>{item.fromAccount}</code> • Memo:{" "}
                    <code>{item.memo || "—"}</code>
                  </div>
                  {item.suspiciousReason ? (
                    <div
                      style={{
                        fontSize: "13px",
                        color: isDark ? "#fbbf24" : "#b45309",
                        fontWeight: 600,
                        overflowWrap: "anywhere",
                      }}
                    >
                      {item.suspiciousReason}
                    </div>
                  ) : (
                    <div
                      style={{
                        fontSize: "12px",
                        color: isDark ? "#34d399" : "#047857",
                        fontWeight: 600,
                      }}
                    >
                      {isAr ? "Memo طبيعي — لا توجد مؤشرات استدراج أو روابط" : "Normal memo — no link or lure"}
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
              borderRadius: "16px",
              padding: "18px",
              display: "grid",
              gap: "18px",
              minWidth: 0,
            }}
          >
            <div style={{ display: "grid", gap: "10px" }}>
              <h2 style={{ margin: 0, fontSize: "18px", fontWeight: 800 }}>
                {isAr
                  ? "سجل المحافظ والروابط المبلغ عنها (مبلّغون فريدون)"
                  : "Flagged Wallets & Links Registry (Unique Reporters)"}
              </h2>
              <p style={{ margin: 0, fontSize: "13px", color: palette.muted }}>
                {isAr
                  ? "كل عنصر يوضح عدد الرواد الفريدين المبلّغين ودرجة الأمان الحالية، ولا يتكرر عدّ نفس الشخص إذا أرسل أكثر من بلاغ."
                  : "Shows unique reporter count and safety score per item; duplicate reports from the same user do not inflate the count."}
              </p>

              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))",
                  gap: "8px",
                }}
              >
                <input
                  type="text"
                  value={registryQuery}
                  onChange={(e) => setRegistryQuery(e.target.value)}
                  placeholder={
                    isAr
                      ? "ابحث بمحفظة أو رابط أو سبب..."
                      : "Search by wallet, URL, or reason..."
                  }
                  style={inputStyle}
                />
                <select
                  value={registryFilter}
                  onChange={(e) =>
                    setRegistryFilter(e.target.value as "all" | "wallet" | "url")
                  }
                  style={inputStyle}
                >
                  <option value="all">{isAr ? "الكل (محافظ + روابط)" : "All (Wallets + URLs)"}</option>
                  <option value="wallet">{isAr ? "المحافظ فقط" : "Wallets only"}</option>
                  <option value="url">{isAr ? "الروابط فقط" : "URLs only"}</option>
                </select>
              </div>

              <div style={{ display: "grid", gap: "10px" }}>
                {filteredRegistry.length === 0 ? (
                  <div
                    style={{
                      backgroundColor: palette.cardSoft,
                      border: `1px solid ${palette.border}`,
                      borderRadius: "13px",
                      padding: "14px",
                      fontSize: "13px",
                      color: palette.muted,
                    }}
                  >
                    {isAr
                      ? "لا توجد عناصر مطابقة لبحثك الحالي."
                      : "No items match your current search or filter."}
                  </div>
                ) : (
                  filteredRegistry.map((item) => (
                    <div
                      key={item.id}
                      style={{
                        backgroundColor: palette.cardSoft,
                        border: `1px solid ${palette.border}`,
                        borderRadius: "13px",
                        padding: "14px",
                        display: "grid",
                        gap: "8px",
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
                        <strong style={{ fontSize: "14px", overflowWrap: "anywhere" }}>
                          {item.target}
                        </strong>
                        <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", fontSize: "12px", fontWeight: 700 }}>
                          <span
                            style={{
                              padding: "4px 10px",
                              borderRadius: "999px",
                              backgroundColor: "rgba(239, 68, 68, 0.16)",
                              color: isDark ? "#f87171" : "#b91c1c",
                            }}
                          >
                            {item.reportersCount}{" "}
                            {isAr ? "رائد أبلغوا" : "Reporters"}
                          </span>
                          <span
                            style={{
                              padding: "4px 10px",
                              borderRadius: "999px",
                              backgroundColor: palette.cardBg,
                              border: `1px solid ${palette.border}`,
                            }}
                          >
                            {isAr ? "درجة الأمان" : "Safety"}: {item.safetyScore}/100
                          </span>
                        </div>
                      </div>

                      <div style={{ fontSize: "13px", color: palette.muted, overflowWrap: "anywhere" }}>
                        {isAr ? item.reasonAr : item.reasonEn}
                      </div>
                      <div style={{ fontSize: "11px", color: palette.muted }}>
                        {isAr ? "آخر تحديث" : "Updated"}: {item.lastUpdated}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>

            <hr style={{ border: "none", borderTop: `1px solid ${palette.border}`, margin: 0 }} />

            <div style={{ display: "grid", gap: "12px" }}>
              <div>
                <h3 style={{ margin: 0, fontSize: "16px", fontWeight: 800 }}>
                  {isAr ? "تسجيل بلاغ جديد وإرفاق لقطة شاشة" : "Submit New Report & Screenshot"}
                </h3>
                <p style={{ margin: "4px 0 0", fontSize: "12px", color: palette.muted, lineHeight: 1.55 }}>
                  {isAr
                    ? "يساعد بلاغك في تحذير مستخدمي TrustMesh فوراً وتجهيز ملخص أدلة منظم لك؛ لا يتم إرسال أي Passphrase أبدًا."
                    : "Alerts TrustMesh users immediately and prepares a structured evidence summary for you; never include a Passphrase."}
                </p>
              </div>

              <form onSubmit={handleSaveReport} style={{ display: "grid", gap: "10px" }}>
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))",
                    gap: "10px",
                  }}
                >
                  <select
                    value={suspectType}
                    onChange={(e) => setSuspectType(e.target.value as "wallet" | "url")}
                    style={inputStyle}
                  >
                    <option value="wallet">{isAr ? "محفظة مشتبه بها" : "Suspect Wallet"}</option>
                    <option value="url">{isAr ? "رابط احتيال" : "Phishing URL"}</option>
                  </select>

                  <input
                    type="text"
                    value={suspectTarget}
                    onChange={(e) => setSuspectTarget(e.target.value)}
                    placeholder={isAr ? "عنوان المحفظة أو الرابط *" : "Suspect wallet or URL *"}
                    style={inputStyle}
                  />

                  <input
                    type="date"
                    value={incidentDate}
                    onChange={(e) => setIncidentDate(e.target.value)}
                    style={inputStyle}
                  />

                  <input
                    type="text"
                    value={txHash}
                    onChange={(e) => setTxHash(e.target.value)}
                    placeholder={
                      isAr ? "رقم المعاملة / Tx Hash (اختياري)" : "Transaction hash (optional)"
                    }
                    style={inputStyle}
                  />
                </div>

                <div
                  style={{
                    padding: "12px",
                    borderRadius: "11px",
                    border: `1px dashed ${palette.border}`,
                    backgroundColor: palette.cardSoft,
                    display: "grid",
                    gap: "8px",
                  }}
                >
                  <label style={{ fontSize: "13px", fontWeight: 600 }}>
                    {isAr
                      ? "إرفاق لقطة شاشة للمعاملة (اختياري — للمعاينة والتصدير)"
                      : "Attach transaction screenshot (optional — for preview & export)"}
                  </label>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleEvidenceFileChange}
                    style={{ fontSize: "13px", color: palette.muted }}
                  />
                  {evidenceFileName && (
                    <div style={{ fontSize: "12px", color: palette.accent }}>
                      {evidenceFileName}
                    </div>
                  )}
                  {evidencePreviewUrl && (
                    <img
                      src={evidencePreviewUrl}
                      alt="Evidence preview"
                      style={{
                        maxWidth: "260px",
                        maxHeight: "160px",
                        borderRadius: "8px",
                        objectFit: "cover",
                        border: `1px solid ${palette.border}`,
                      }}
                    />
                  )}
                </div>

                <textarea
                  rows={3}
                  value={summary}
                  onChange={(e) => setSummary(e.target.value)}
                  placeholder={
                    isAr
                      ? "اشرح ما حدث بدقة (مثلاً: تحويل مشبوه أو رابط احتيال في Memo) *"
                      : "Describe what happened clearly (e.g. suspicious transfer or Memo link) *"
                  }
                  style={inputStyle}
                />

                <button
                  type="submit"
                  style={{
                    minHeight: "46px",
                    width: "100%",
                    padding: "11px 20px",
                    borderRadius: "11px",
                    border: "none",
                    backgroundColor: palette.accent,
                    color: isDark ? "#06101d" : "#ffffff",
                    fontWeight: 700,
                    fontSize: "14px",
                    cursor: "pointer",
                  }}
                >
                  {isAr ? "إرسال البلاغ وتحديث السجل" : "Submit Report & Update Registry"}
                </button>
              </form>

              {reportMsg && (
                <div
                  style={{
                    fontSize: "13px",
                    fontWeight: 600,
                    color: isDark ? "#34d399" : "#047857",
                    overflowWrap: "anywhere",
                  }}
                >
                  {reportMsg}
                </div>
              )}

              {reports.length > 0 && (
                <div style={{ display: "grid", gap: "10px" }}>
                  {reports.map((rep) => (
                    <div
                      key={rep.reportId}
                      style={{
                        backgroundColor: palette.cardSoft,
                        border: `1px solid ${palette.border}`,
                        borderRadius: "12px",
                        padding: "13px",
                        fontSize: "13px",
                        display: "grid",
                        gap: "6px",
                        minWidth: 0,
                      }}
                    >
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "8px" }}>
                        <strong style={{ overflowWrap: "anywhere" }}>
                          {rep.reportId} • {rep.suspectWalletOrUrl}
                        </strong>
                        <button
                          type="button"
                          onClick={() => void handleCopyReportSummary(rep)}
                          style={{
                            padding: "5px 10px",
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
                              ? "نسخ ملخص البلاغ"
                              : "Copy Summary"}
                        </button>
                      </div>
                      <span style={{ color: palette.muted, fontSize: "12px" }}>
                        {rep.incidentDate} {rep.txHash ? `• Tx: ${rep.txHash}` : ""}
                      </span>
                      <div style={{ color: palette.text, overflowWrap: "anywhere" }}>{rep.summary}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>
        )}

        {section === "settings" && (
          <section
            style={{
              backgroundColor: palette.cardBg,
              border: `1px solid ${palette.border}`,
              borderRadius: "16px",
              padding: "18px",
              display: "grid",
              gap: "14px",
              minWidth: 0,
            }}
          >
            <div>
              <h2 style={{ margin: 0, fontSize: "18px", fontWeight: 800 }}>
                {isAr ? "إعدادات المنصة والتفضيلات" : "Workspace Settings"}
              </h2>
              <p style={{ margin: "5px 0 0", fontSize: "13px", color: palette.muted }}>
                {isAr
                  ? "تحكم في المظهر واللغة ومستوى التنبيهات."
                  : "Customize appearance, language, and alert preferences."}
              </p>
            </div>

            <form onSubmit={handleSaveSettings} style={{ display: "grid", gap: "12px" }}>
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))",
                  gap: "10px",
                }}
              >
                <button
                  type="button"
                  onClick={toggleTheme}
                  style={{
                    minHeight: "42px",
                    padding: "10px 14px",
                    borderRadius: "10px",
                    border: `1px solid ${palette.border}`,
                    backgroundColor: palette.cardSoft,
                    color: palette.text,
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
                    minHeight: "42px",
                    padding: "10px 14px",
                    borderRadius: "10px",
                    border: `1px solid ${palette.border}`,
                    backgroundColor: palette.cardSoft,
                    color: palette.text,
                    fontWeight: 600,
                    cursor: "pointer",
                  }}
                >
                  {t.langBtn}
                </button>
              </div>

              <label
                style={{
                  display: "flex",
                  alignItems: "flex-start",
                  gap: "10px",
                  fontSize: "14px",
                  lineHeight: 1.5,
                  cursor: "pointer",
                }}
              >
                <input
                  type="checkbox"
                  checked={autoStrictWarning}
                  onChange={(e) => setAutoStrictWarning(e.target.checked)}
                  style={{ marginTop: "3px", flexShrink: 0 }}
                />
                <span>
                  {isAr
                    ? "تفعيل التحذير الصارم عند رصد كلمات احتيال أو روابط غير مشفرة"
                    : "Enable strict warning on high-risk phishing keywords or plain HTTP links"}
                </span>
              </label>

              <label
                style={{
                  display: "flex",
                  alignItems: "flex-start",
                  gap: "10px",
                  fontSize: "14px",
                  lineHeight: 1.5,
                  cursor: "pointer",
                }}
              >
                <input
                  type="checkbox"
                  checked={showPreviewBadges}
                  onChange={(e) => setShowPreviewBadges(e.target.checked)}
                  style={{ marginTop: "3px", flexShrink: 0 }}
                />
                <span>
                  {isAr
                    ? "إظهار ملاحظات حالة الفحص والمصدر أسفل النتائج"
                    : "Show scan source & mode notes beneath results"}
                </span>
              </label>

              <button
                type="submit"
                style={{
                  minHeight: "46px",
                  width: "100%",
                  padding: "10px 18px",
                  borderRadius: "11px",
                  border: "none",
                  backgroundColor: palette.accent,
                  color: isDark ? "#06101d" : "#ffffff",
                  fontWeight: 700,
                  fontSize: "14px",
                  cursor: "pointer",
                }}
              >
                {isAr ? "حفظ الإعدادات" : "Save Settings"}
              </button>
            </form>

            {settingsSavedMsg && (
              <div style={{ fontSize: "13px", fontWeight: 600, color: isDark ? "#34d399" : "#047857" }}>
                {settingsSavedMsg}
              </div>
            )}
          </section>
        )}

        {section === "privacy" && (
          <section
            style={{
              backgroundColor: palette.cardBg,
              border: `1px solid ${palette.border}`,
              borderRadius: "16px",
              padding: "18px",
              display: "grid",
              gap: "12px",
              minWidth: 0,
            }}
          >
            <h2 style={{ margin: 0, fontSize: "18px", fontWeight: 800 }}>
              {isAr ? "سياسة الخصوصية والأمان" : "Privacy & Security Policy"}
            </h2>
            <ul
              style={{
                margin: 0,
                paddingInlineStart: "18px",
                fontSize: "14px",
                color: palette.muted,
                lineHeight: 1.75,
              }}
            >
              <li>
                {isAr
                  ? "لا يطلب TrustMesh أي Passphrase أو مفاتيح خاصة بأي شكل من الأشكال."
                  : "TrustMesh never asks for your Passphrase or private keys under any circumstances."}
              </li>
              <li>
                {isAr
                  ? "تتم مصادقة Pi عبر Pi Browser وصلاحية username فقط مع التحقق الخادمي."
                  : "Pi authentication uses Pi Browser with username scope and server-side verification."}
              </li>
              <li>
                {isAr
                  ? "البلاغات في TrustMesh تحذّر مستخدمي المنصة وتجهّز ملف أدلة منظماً للمبلّغ، ولا تمثل قناة إرسال آلية للكور تيم."
                  : "Reports in TrustMesh warn platform users and organize an evidence summary for the reporter; they do not auto-submit to the Core Team."}
              </li>
              <li>
                {isAr
                  ? "نتائج الفحص التلقائية أداة مساعدة لتقليل المخاطر ولا تغني عن التحقق الشخصي."
                  : "Automated risk indicators assist decision-making and do not replace personal due diligence."}
              </li>
            </ul>
          </section>
        )}

        {section === "contact" && (
          <section
            style={{
              backgroundColor: palette.cardBg,
              border: `1px solid ${palette.border}`,
              borderRadius: "16px",
              padding: "18px",
              display: "grid",
              gap: "14px",
              minWidth: 0,
            }}
          >
            <div>
              <h2 style={{ margin: 0, fontSize: "18px", fontWeight: 800 }}>
                {isAr ? "تواصل معنا" : "Contact Us"}
              </h2>
              <p style={{ margin: "5px 0 0", fontSize: "13px", color: palette.muted }}>
                {isAr
                  ? "أرسل ملاحظة أمنية أو استفساراً أو اقتراح تطوير لفريق TrustMesh."
                  : "Send a security note, inquiry, or feature suggestion to the TrustMesh team."}
              </p>
            </div>

            <form onSubmit={handleContactSubmit} style={{ display: "grid", gap: "10px" }}>
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))",
                  gap: "10px",
                }}
              >
                <input
                  type="text"
                  value={contactName}
                  onChange={(e) => setContactName(e.target.value)}
                  placeholder={isAr ? "الاسم *" : "Your name *"}
                  style={inputStyle}
                />
                <input
                  type="email"
                  value={contactEmail}
                  onChange={(e) => setContactEmail(e.target.value)}
                  placeholder={isAr ? "البريد الإلكتروني (اختياري)" : "Email (optional)"}
                  style={inputStyle}
                />
                <select
                  value={contactTopic}
                  onChange={(e) => setContactTopic(e.target.value)}
                  style={inputStyle}
                >
                  <option value="security-feedback">
                    {isAr ? "ملاحظة أمنية" : "Security Feedback"}
                  </option>
                  <option value="false-positive">
                    {isAr ? "إبلاغ عن نتيجة خاطئة" : "Report False Positive"}
                  </option>
                  <option value="partnership">
                    {isAr ? "استفسار أو تعاون" : "Inquiry / Collaboration"}
                  </option>
                </select>
              </div>

              <textarea
                rows={4}
                value={contactMessage}
                onChange={(e) => setContactMessage(e.target.value)}
                placeholder={isAr ? "اكتب رسالتك هنا *" : "Write your message *"}
                style={inputStyle}
              />

              <button
                type="submit"
                style={{
                  minHeight: "46px",
                  width: "100%",
                  padding: "11px 20px",
                  borderRadius: "11px",
                  border: "none",
                  backgroundColor: palette.accent,
                  color: isDark ? "#06101d" : "#ffffff",
                  fontWeight: 700,
                  fontSize: "14px",
                  cursor: "pointer",
                }}
              >
                {isAr ? "إرسال الرسالة" : "Send Message"}
              </button>
            </form>

            {contactSentMsg && (
              <div
                style={{
                  fontSize: "13px",
                  fontWeight: 600,
                  color: isDark ? "#34d399" : "#047857",
                  overflowWrap: "anywhere",
                }}
              >
                {contactSentMsg}
              </div>
            )}
          </section>
        )}

        <footer
          style={{
            backgroundColor: palette.cardBg,
            border: `1px solid ${palette.border}`,
            borderRadius: "15px",
            padding: "14px 16px",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: "10px",
            fontSize: "13px",
            color: palette.muted,
          }}
        >
          <div>
            <strong>TrustMesh</strong> •{" "}
            {isAr ? "حماية معاملات Pi" : "Pi Transaction Security"}
          </div>
          <div style={{ display: "flex", gap: "14px", flexWrap: "wrap" }}>
            <button
              type="button"
              onClick={() => setSection("privacy")}
              style={{
                minHeight: "36px",
                background: "none",
                border: "none",
                color: palette.accent,
                cursor: "pointer",
                fontWeight: 600,
              }}
            >
              {t.nav.privacy}
            </button>
            <button
              type="button"
              onClick={() => setSection("contact")}
              style={{
                minHeight: "36px",
                background: "none",
                border: "none",
                color: palette.accent,
                cursor: "pointer",
                fontWeight: 600,
              }}
            >
              {t.nav.contact}
            </button>
            <button
              type="button"
              onClick={() => setSection("settings")}
              style={{
                minHeight: "36px",
                background: "none",
                border: "none",
                color: palette.accent,
                cursor: "pointer",
                fontWeight: 600,
              }}
            >
              {t.nav.settings}
            </button>
          </div>
        </footer>
      </div>
    </div>
  );
}
