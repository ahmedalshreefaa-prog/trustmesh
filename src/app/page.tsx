"use client";

import React, { useEffect, useState } from "react";
import { PiAuthGate } from "@/components/PiAuthGate";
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
    memo: "Order #7742 — invoice settlement",
    suspiciousReason: null,
  },
];

function evaluateLocalThreat(target: string, targetType: "url" | "wallet"): ThreatScanResult {
  const normalized = target.trim().toLowerCase();
  let riskLevel: RiskLevel = "safe";
  let score = 12;
  const reasons: string[] = ["No phishing lure, drain pattern, or spoofed prompt detected."];

  if (
    normalized.includes("claim") ||
    normalized.includes("free-pi") ||
    normalized.includes("verify-wallet") ||
    normalized.includes("airdrop") ||
    normalized.includes("passphrase") ||
    normalized.includes("seed")
  ) {
    riskLevel = "malicious";
    score = 95;
    reasons.splice(
      0,
      reasons.length,
      "High-risk lure keywords commonly associated with Pi phishing or credential theft."
    );
  } else if (normalized.startsWith("http://") || normalized.length < 6) {
    riskLevel = "suspicious";
    score = 63;
    reasons.splice(
      0,
      reasons.length,
      "Unencrypted transport or short/incomplete target requires caution before trusting."
    );
  }

  return {
    target: target.trim(),
    targetType,
    riskLevel,
    score,
    reasons,
    cached: false,
    checkedAt: new Date().toISOString(),
  };
}

function analyzeDomainSpoof(rawInput: string): {
  domain: string;
  score: number;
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
      verdict: "suspicious",
      findings: ["Enter a domain or link to analyze."],
    };
  }

  if (rawInput.trim().toLowerCase().startsWith("http://")) {
    score += 25;
    findings.push("Uses unencrypted HTTP instead of HTTPS.");
  }
  if (cleaned.includes("-") && (cleaned.includes("pi") || cleaned.includes("wallet"))) {
    score += 35;
    findings.push("Hyphenated brand-like domain structure often used in lookalike pages.");
  }
  if (/[^\x00-\x7F]/.test(cleaned)) {
    score += 40;
    findings.push("Contains non-ASCII characters (potential homograph/IDN lookalike).");
  }
  if (
    cleaned.includes("claim") ||
    cleaned.includes("login") ||
    cleaned.includes("auth") ||
    cleaned.includes("unlock")
  ) {
    score += 30;
    findings.push("Includes action/auth keywords frequently paired with fake verification pages.");
  }

  const finalScore = Math.min(100, score);
  if (findings.length === 0) {
    findings.push("No obvious lookalike or phishing heuristics triggered in local check.");
  }

  const verdict: "safe" | "suspicious" | "malicious" =
    finalScore >= 70 ? "malicious" : finalScore >= 35 ? "suspicious" : "safe";

  return { domain: cleaned, score: finalScore, verdict, findings };
}

export default function HomePage() {
  const [user, setUser] = useState<PiAuthenticatedUser | null>(null);
  const [theme, setTheme] = useState<ThemeMode>("dark");
  const [lang, setLang] = useState<LangMode>("ar");
  const [section, setSection] = useState<NavSection>("scanner");

  // فحص التهديدات
  const [targetType, setTargetType] = useState<"url" | "wallet">("url");
  const [targetInput, setTargetInput] = useState("");
  const [scanning, setScanning] = useState(false);
  const [scanResult, setScanResult] = useState<ThreatScanResult | null>(null);
  const [scanHistory, setScanHistory] = useState<ThreatScanResult[]>([]);
  const [scanStatus, setScanStatus] = useState<string | null>(null);

  // حارس النطاقات والتصيد
  const [phishingInput, setPhishingInput] = useState("");
  const [phishingReport, setPhishingReport] = useState<ReturnType<typeof analyzeDomainSpoof> | null>(
    null
  );

  // تنبيهات Memo
  const [memos] = useState<MemoAlertItem[]>(SAMPLE_MEMOS);
  const [onlySuspicious, setOnlySuspicious] = useState(true);

  // بلاغات الأدلة
  const [suspectTarget, setSuspectTarget] = useState("");
  const [incidentDate, setIncidentDate] = useState("2026-12-08");
  const [txHash, setTxHash] = useState("");
  const [summary, setSummary] = useState("");
  const [reports, setReports] = useState<TheftEvidenceReport[]>([]);
  const [reportMsg, setReportMsg] = useState<string | null>(null);

  // الإعدادات
  const [autoStrictWarning, setAutoStrictWarning] = useState(true);
  const [showPreviewBadges, setShowPreviewBadges] = useState(true);
  const [settingsSavedMsg, setSettingsSavedMsg] = useState<string | null>(null);

  // تواصل معنا
  const [contactName, setContactName] = useState("");
  const [contactEmail, setContactEmail] = useState("");
  const [contactTopic, setContactTopic] = useState("security-feedback");
  const [contactMessage, setContactMessage] = useState("");
  const [contactSentMsg, setContactSentMsg] = useState<string | null>(null);

  useEffect(() => {
    try {
      const savedTheme = window.localStorage.getItem("trustmesh_theme") as ThemeMode | null;
      const savedLang = window.localStorage.getItem("trustmesh_lang") as LangMode | null;
      if (savedTheme === "dark" || savedTheme === "light") setTheme(savedTheme);
      if (savedLang === "ar" || savedLang === "en") setLang(savedLang);
    } catch {
      // تجاهل أخطاء التخزين المحلي
    }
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
      ? "متوافق مع Pi Browser والموبايل • معايير أمان متقدمة"
      : "Optimized for Pi Browser & Mobile • Security Suite",
    brandSub: "TRUSTMESH PI SECURITY • EXECUTIVE EDITION",
    title: isAr
      ? "منصة TrustMesh لحماية معاملات Pi واستخبارات التهديدات"
      : "TrustMesh Pi Transaction Shield & Threat Intelligence",
    subtitle: isAr
      ? "حماية استباقية لفحص الروابط والمحافظ وكشف محاولات التصيد ومراقبة Memo وتوثيق الأدلة — لا يُطلب أي Passphrase أبدًا."
      : "Proactive URL & wallet scanning, phishing lookalike guard, Memo anomaly alerts, and evidence logging — never enter your Passphrase.",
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
      scanner: isAr ? "فحص التهديدات" : "Threat Scanner",
      phishing: isAr ? "حارس التصيد" : "Phishing Guard",
      memos: isAr ? "تنبيهات Memo" : "Memo Alerts",
      reports: isAr ? "بلاغ الأدلة" : "Evidence Report",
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

  async function executeScan(rawTarget: string, rawType: "url" | "wallet") {
    const clean = rawTarget.trim();
    if (!clean) return;
    setScanning(true);
    setScanStatus(null);

    try {
      const res = await fetch("/api/scan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ target: clean, targetType: rawType }),
      });
      if (res.ok) {
        const data = (await res.json()) as ThreatScanResult;
        setScanResult(data);
        setScanHistory((prev) => [data, ...prev.slice(0, 4)]);
        setScanStatus(isAr ? "تم الفحص عبر /api/scan" : "Scanned via /api/scan");
        setScanning(false);
        return;
      }
    } catch {
      // fallback محلي أثناء مرحلة تجهيز الواجهة
    }

    const result = evaluateLocalThreat(clean, rawType);
    setScanResult(result);
    setScanHistory((prev) => [result, ...prev.slice(0, 4)]);
    setScanStatus(
      isAr
        ? "وضع معاينة تفاعلي (سيتم ربطه بالمحرك الخلفي في مرحلة الربط)"
        : "Interactive preview mode (backend API wiring comes in the integration step)"
    );
    setScanning(false);
  }

  function handleScanSubmit(e: React.FormEvent) {
    e.preventDefault();
    void executeScan(targetInput, targetType);
  }

  function handlePhishingCheck(e: React.FormEvent) {
    e.preventDefault();
    if (!phishingInput.trim()) return;
    setPhishingReport(analyzeDomainSpoof(phishingInput));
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
    const created: TheftEvidenceReport = {
      reportId: `TM-${Date.now().toString().slice(-6)}`,
      reporterUsername: user?.username || "guest_preview",
      reporterUid: user?.uid || "preview-session",
      incidentDate,
      suspectWalletOrUrl: suspectTarget.trim(),
      txHash: txHash.trim() || undefined,
      summary: summary.trim(),
      createdAt: new Date().toLocaleString(isAr ? "ar-EG" : "en-US"),
    };
    setReports((prev) => [created, ...prev]);
    setSuspectTarget("");
    setTxHash("");
    setSummary("");
    setReportMsg(
      isAr
        ? `تم تسجيل البلاغ ${created.reportId} بنجاح.`
        : `Report ${created.reportId} recorded in session.`
    );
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
        label: isAr ? "آمن" : "SAFE",
      };
    }
    if (level === "suspicious") {
      return {
        bg: "rgba(245, 158, 11, 0.18)",
        fg: isDark ? "#fbbf24" : "#b45309",
        label: isAr ? "مريب" : "SUSPICIOUS",
      };
    }
    if (level === "malicious") {
      return {
        bg: "rgba(239, 68, 68, 0.18)",
        fg: isDark ? "#f87171" : "#b91c1c",
        label: isAr ? "خطير" : "MALICIOUS",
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
        {/* شريط التحكم العلوي: الوضع الليلي + اللغة */}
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

        {/* الهيرو البريميم */}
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

          {/* بطاقات ملخص سريعة */}
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(155px, 1fr))",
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
                {isAr ? "تنبيهات Memo" : "Memo Alerts"}
              </div>
              <div style={{ fontSize: "14px", fontWeight: 700, marginTop: "3px" }}>
                {memos.filter((m) => Boolean(m.suspiciousReason)).length}{" "}
                {isAr ? "تنبيه" : "Alerts"}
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
                {isAr ? "الفحوصات المنفذة" : "Scans in Session"}
              </div>
              <div style={{ fontSize: "14px", fontWeight: 700, marginTop: "3px" }}>
                {scanHistory.length} {isAr ? "فحص" : "Scans"}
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
                {isAr ? "بلاغات الجلسة" : "Session Reports"}
              </div>
              <div style={{ fontSize: "14px", fontWeight: 700, marginTop: "3px" }}>
                {reports.length} {isAr ? "بلاغ" : "Reports"}
              </div>
            </div>
          </div>
        </header>

        {/* بوابة مصادقة Pi — متزامنة مع اللغة والمظهر */}
        <PiAuthGate user={user} onUserChange={setUser} lang={lang} theme={theme} />

        {/* شريط التنقل الرئيسي */}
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

        {/* 1. فحص التهديدات */}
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
                {isAr ? "فحص الروابط وعناوين المحافظ" : "URL & Wallet Risk Scanner"}
              </h2>
              <p style={{ margin: "5px 0 0", fontSize: "13px", color: palette.muted, lineHeight: 1.55 }}>
                {isAr
                  ? "تحقق من الرابط أو المحفظة قبل التفاعل أو إرسال أي معاملة، أو جرّب سيناريو جاهز بنقرة واحدة."
                  : "Inspect a link or wallet address before interacting or signing, or test a sample scenario in one tap."}
              </p>
            </div>

            {/* أزرار تجربة سريعة */}
            <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", alignItems: "center" }}>
              <span style={{ fontSize: "12px", color: palette.muted }}>
                {isAr ? "تجربة سريعة:" : "Quick test:"}
              </span>
              <button
                type="button"
                onClick={() => {
                  setTargetType("url");
                  setTargetInput("https://pi-claim-bonus.example");
                  void executeScan("https://pi-claim-bonus.example", "url");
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
                {isAr ? "رابط احتيال تجريبي" : "Sample Phishing URL"}
              </button>
              <button
                type="button"
                onClick={() => {
                  setTargetType("url");
                  setTargetInput("https://minepi.com");
                  void executeScan("https://minepi.com", "url");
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
                {isAr ? "رابط آمن تجريبي" : "Sample Safe URL"}
              </button>
            </div>

            <form
              onSubmit={handleScanSubmit}
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))",
                gap: "10px",
                alignItems: "stretch",
              }}
            >
              <select
                value={targetType}
                onChange={(e) => setTargetType(e.target.value as "url" | "wallet")}
                style={inputStyle}
              >
                <option value="url">{isAr ? "نوع الفحص: رابط (URL)" : "Type: URL"}</option>
                <option value="wallet">{isAr ? "نوع الفحص: محفظة (Wallet)" : "Type: Wallet"}</option>
              </select>

              <input
                type="text"
                value={targetInput}
                onChange={(e) => setTargetInput(e.target.value)}
                placeholder={
                  isAr
                    ? targetType === "url"
                      ? "مثال: https://claim-pi.example"
                      : "مثال: GCK7...49PQ"
                    : targetType === "url"
                      ? "e.g. https://claim-pi.example"
                      : "e.g. GCK7...49PQ"
                }
                style={inputStyle}
              />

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
                    ? "جاري الفحص..."
                    : "Scanning..."
                  : isAr
                    ? "بدء الفحص"
                    : "Run Scan"}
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
                  gap: "10px",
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
                        {badge.label} • {scanResult.score}/100
                      </span>
                    );
                  })()}
                </div>

                {/* شريط تقدم بصري للدرجة */}
                <div
                  style={{
                    width: "100%",
                    height: "8px",
                    borderRadius: "999px",
                    backgroundColor: isDark ? "#1e293b" : "#e2e8f0",
                    overflow: "hidden",
                  }}
                >
                  <div
                    style={{
                      width: `${Math.min(100, Math.max(0, scanResult.score))}%`,
                      height: "100%",
                      backgroundColor:
                        scanResult.riskLevel === "malicious"
                          ? "#ef4444"
                          : scanResult.riskLevel === "suspicious"
                            ? "#f59e0b"
                            : "#10b981",
                    }}
                  />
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

        {/* 2. حارس النطاقات والتصيد */}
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
                  ? "تحقق من اسم النطاق أو الرابط قبل إدخال أي بيانات أو التفاعل مع صفحات تدّعي تقديم مكافآت Pi."
                  : "Check a domain or link for lookalike patterns, unencrypted links, or credential-harvesting lures."}
              </p>
            </div>

            <form
              onSubmit={handlePhishingCheck}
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
                  {(() => {
                    const pill = getRiskPill(phishingReport.verdict);
                    return (
                      <span
                        style={{
                          backgroundColor: pill.bg,
                          color: pill.fg,
                          padding: "5px 12px",
                          borderRadius: "999px",
                          fontSize: "12px",
                          fontWeight: 800,
                        }}
                      >
                        {pill.label} • {phishingReport.score}/100
                      </span>
                    );
                  })()}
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

        {/* 3. تنبيهات Memo */}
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
                    ? "رصد الروابط أو العبارات المشبوهة داخل حقل Memo للمعاملات."
                    : "Detect suspicious links or prompts inside transaction memos."}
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
                  {item.suspiciousReason && (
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
                  )}
                </div>
              ))}
            </div>
          </section>
        )}

        {/* 4. تسجيل بلاغ أدلة */}
        {section === "reports" && (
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
                {isAr ? "تسجيل بلاغ أدلة" : "Incident & Evidence Log"}
              </h2>
              <p style={{ margin: "5px 0 0", fontSize: "13px", color: palette.muted }}>
                {isAr
                  ? "توثيق بيانات المحفظة أو الرابط المشتبه به وتفاصيل الواقعة."
                  : "Record suspect wallet/URL evidence and incident details."}
              </p>
            </div>

            <form onSubmit={handleSaveReport} style={{ display: "grid", gap: "10px" }}>
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))",
                  gap: "10px",
                }}
              >
                <input
                  type="text"
                  value={suspectTarget}
                  onChange={(e) => setSuspectTarget(e.target.value)}
                  placeholder={isAr ? "المحفظة أو الرابط المشتبه به *" : "Suspect wallet or URL *"}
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

              <textarea
                rows={3}
                value={summary}
                onChange={(e) => setSummary(e.target.value)}
                placeholder={isAr ? "اكتب ملخصاً دقيقاً للواقعة *" : "Describe the incident clearly *"}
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
                {isAr ? "حفظ البلاغ" : "Save Evidence Report"}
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
                      minWidth: 0,
                    }}
                  >
                    <strong style={{ overflowWrap: "anywhere" }}>
                      {rep.reportId} • {rep.suspectWalletOrUrl}
                    </strong>{" "}
                    <span style={{ color: palette.muted }}>({rep.incidentDate})</span>
                    <div style={{ marginTop: "6px", color: palette.text, overflowWrap: "anywhere" }}>
                      {rep.summary}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {/* 5. الإعدادات */}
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

        {/* 6. الخصوصية */}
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
                  ? "تفضيلات المظهر واللغة تُحفظ محلياً في المتصفح ويمكنك مسح بيانات الجلسة أو تسجيل الخروج في أي وقت."
                  : "Theme and language choices stay in browser storage; clear session data or sign out anytime."}
              </li>
              <li>
                {isAr
                  ? "نتائج الفحص التلقائية أداة مساعدة لتقليل المخاطر ولا تغني عن التحقق الشخصي."
                  : "Automated risk indicators assist decision-making and do not replace personal due diligence."}
              </li>
            </ul>
          </section>
        )}

        {/* 7. تواصل معنا */}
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

        {/* فوتر بريميم بروابط تنقل سريعة */}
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
