// Updated: 2026-12-12
"use client";
import React, { useCallback, useEffect, useState } from "react";
import { PiAuthGate } from "@/components/PiAuthGate";
import { ConsentDisclaimerGate } from "@/components/ConsentDisclaimerGate";
import { AppReputationHub } from "@/components/AppReputationHub";
import type {
  CredibilityTier,
  PiAuthenticatedUser,
  PublicReportItem,
  RegistrySummaryItem,
  ReporterProfileSummary,
  ThreatScanResult,
} from "@/types/security";

type LanguageCode = "ar" | "en" | "es" | "vi";
type MainTab = "scan" | "apps" | "reports" | "trust" | "settings";

interface ReportsApiResponse {
  reports: PublicReportItem[];
  count: number;
  registrySummary: RegistrySummaryItem[];
  myProfile: ReporterProfileSummary | null;
  storageMode: "persistent-upstash" | "memory-fallback";
}

interface CommunityStats {
  totalScans: number;
  flaggedTargets: number;
  activeGuardians: number;
}

const Icons = {
  Scan: () => <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>,
  Apps: () => <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/></svg>,
  Reports: () => <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/><polyline points="10 9 9 9 8 9"/></svg>,
  Trust: () => <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="M12 8v8"/><path d="M8 12h8"/></svg>,
  Settings: () => <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>,
};

export default function TrustMeshPage() {
  const [lang, setLang] = useState<LanguageCode>("ar");
  const [darkMode, setDarkMode] = useState<boolean>(true);
  const [activeTab, setActiveTab] = useState<MainTab>("scan");
  const [user, setUser] = useState<PiAuthenticatedUser | null>(null);
  const [isExternalBrowser, setIsExternalBrowser] = useState<boolean>(false);
  const [showConsentModal, setShowConsentModal] = useState<boolean>(false);

  const [stats, setStats] = useState<CommunityStats>({ totalScans: 0, flaggedTargets: 0, activeGuardians: 0 });
  const [reports, setReports] = useState<PublicReportItem[]>([]);
  const [registrySummary, setRegistrySummary] = useState<RegistrySummaryItem[]>([]);
  const [myProfile, setMyProfile] = useState<ReporterProfileSummary | null>(null);
  const [reportsLoading, setReportsLoading] = useState<boolean>(false);

  const [scanTarget, setScanTarget] = useState<string>("");
  const [scanMemo, setScanMemo] = useState<string>("");
  const [scanLoading, setScanLoading] = useState<boolean>(false);
  const [scanError, setScanError] = useState<string | null>(null);
  const [scanResult, setScanResult] = useState<ThreatScanResult | null>(null);

  const [showNewReportForm, setShowNewReportForm] = useState<boolean>(false);
  const [reportFilter, setReportFilter] = useState<"all" | "verified" | "pending">("all");
  const [reportTargetType, setReportTargetType] = useState<"wallet" | "url">("wallet");
  const [reportSuspect, setReportSuspect] = useState<string>("");
  const [reportDate, setReportDate] = useState<string>(() => new Date().toISOString().slice(0, 10));
  const [reportTxHash, setReportTxHash] = useState<string>("");
  const [reportSummary, setReportSummary] = useState<string>("");
  const [reportImage, setReportImage] = useState<string | null>(null);
  const [reportSubmitting, setReportSubmitting] = useState<boolean>(false);
  const [reportFeedback, setReportFeedback] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const [trustQuery, setTrustQuery] = useState<string>("");
  const [trustLoading, setTrustLoading] = useState<boolean>(false);
  const [trustResult, setTrustResult] = useState<Record<string, unknown> | null>(null);
  const [disputeTarget, setDisputeTarget] = useState<string>("");
  const [disputeReason, setDisputeReason] = useState<string>("");
  const [disputeStatus, setDisputeStatus] = useState<string | null>(null);

  const isAr = lang === "ar";

  // 👇 السر هنا: تثبيت الدالة دي عشان ميحصلش Infinite Loop يعطل الـ Auth
  const handleSdkEnvironmentChange = useCallback((inPi: boolean) => {
    setIsExternalBrowser(!inPi);
  }, []);

  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = isAr ? "rtl" : "ltr";
  }, [lang, isAr]);

  const loadData = useCallback(async () => {
    setReportsLoading(true);
    try {
      const headers: Record<string, string> = {};
      if (user?.accessToken) headers.Authorization = `Bearer ${user.accessToken}`;
      const [reportsRes, statsRes] = await Promise.all([
        fetch("/api/reports", { headers, cache: "no-store" }),
        fetch("/api/reputation", { cache: "no-store" }),
      ]);
      if (reportsRes.ok) {
        const rData = (await reportsRes.json()) as ReportsApiResponse;
        setReports(Array.isArray(rData.reports) ? rData.reports : []);
        setRegistrySummary(Array.isArray(rData.registrySummary) ? rData.registrySummary : []);
        setMyProfile(rData.myProfile || null);
      }
      if (statsRes.ok) {
        const sData = await statsRes.json();
        if (sData?.stats) setStats(sData.stats);
      }
    } catch {}
    finally { setReportsLoading(false); }
  }, [user]);

  useEffect(() => { void loadData(); }, [loadData]);

  const executeScan = async (targetVal: string, memoVal: string) => {
    const cleanTarget = targetVal.trim();
    const cleanMemo = memoVal.trim();
    if (!cleanTarget && !cleanMemo) {
      setScanError(isAr ? "أدخل عنوان محفظة أو رابط للفحص." : "Enter a wallet address or URL.");
      return;
    }
    setScanLoading(true); setScanError(null); setScanResult(null);
    try {
      const token = localStorage.getItem("pi_access_token");
      const res = await fetch("/api/scan", {
        method: "POST",
        headers: { 
          "Content-Type": "application/json",
          ...(token ? { "Authorization": `Bearer ${token}` } : {})
        },
        body: JSON.stringify({ target: cleanTarget, memo: cleanMemo, isAr }),
      });
      const data = await res.json();
      if (!res.ok) {
        setScanError(data?.error || (isAr ? "تعذر إتمام الفحص." : "Unable to complete scan."));
        return;
      }
      setScanResult(data as ThreatScanResult);
      setStats((prev) => ({ ...prev, totalScans: prev.totalScans + 1 }));
    } catch {
      setScanError(isAr ? "حدث خطأ في الاتصال." : "Network error.");
    } finally {
      setScanLoading(false);
    }
  };

  const handleSubmitReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user?.accessToken) { setReportFeedback({ type: "error", text: isAr ? "يرجى تسجيل الدخول أولاً." : "Please sign in first." }); return; }
    if (!reportSuspect.trim() || !reportSummary.trim()) { setReportFeedback({ type: "error", text: isAr ? "أدخل الهدف ووصف الواقعة." : "Enter target and summary." }); return; }
    setReportSubmitting(true); setReportFeedback(null);
    try {
      const res = await fetch("/api/reports", {
        method: "POST",
        headers: { "Content-Type": "application/json", "Authorization": `Bearer ${user.accessToken}` },
        body: JSON.stringify({ targetType: reportTargetType, suspectWalletOrUrl: reportSuspect.trim(), incidentDate: reportDate, txHash: reportTxHash.trim() || undefined, summary: reportSummary.trim(), evidenceImage: reportImage || undefined }),
      });
      const data = await res.json();
      if (!res.ok) { setReportFeedback({ type: "error", text: data?.error || "Failed to submit report." }); return; }
      setReportSuspect(""); setReportTxHash(""); setReportSummary(""); setReportImage(null);
      setReportFeedback({ type: "success", text: isAr ? "✅ تم استلام البلاغ." : "✅ Report submitted." });
      await loadData();
    } catch { setReportFeedback({ type: "error", text: "Network error." }); } 
    finally { setReportSubmitting(false); }
  };

  const handleTrustSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = trustQuery.trim();
    if (!q) return;
    setTrustLoading(true); setTrustResult(null);
    try {
      const res = await fetch(`/api/reputation?q=${encodeURIComponent(q)}`, { cache: "no-store" });
      if (res.ok) { const data = await res.json(); setTrustResult(data?.result || null); }
    } finally { setTrustLoading(false); }
  };

  const filteredReports = reports.filter((r) => {
    if (reportFilter === "verified") return r.verificationStatus === "on_chain_verified" || r.verificationStatus === "community_verified";
    if (reportFilter === "pending") return r.verificationStatus === "pending_review";
    return true;
  });

  const getTierDisplay = (tier?: CredibilityTier) => {
    switch (tier) {
      case "verified_sentinel": return { title: isAr ? "حارس معتمد" : "Verified Sentinel", color: "var(--accent-primary)" };
      case "trusted_guardian": return { title: isAr ? "مُبلِّغ موثوق" : "Trusted Guardian", color: "var(--color-safe)" };
      case "low_credibility": return { title: isAr ? "مصداقية منخفضة" : "Low Credibility", color: "var(--color-danger)" };
      default: return { title: isAr ? "رائد نشط" : "Active Pioneer", color: "var(--text-secondary)" };
    }
  };

  const numericSafetyScore = Number(scanResult?.safetyScore ?? 100);
  const ringCircumference = 2 * Math.PI * 26;

  return (
    <div style={{ minHeight: "100vh", background: darkMode ? "var(--bg-main)" : "#F8FAFC", color: darkMode ? "var(--text-primary)" : "#0F172A", paddingBottom: "100px", transition: "background 0.3s ease, color 0.3s ease" }}>
      
      <ConsentDisclaimerGate lang={lang} darkMode={darkMode} forceOpen={showConsentModal} onCloseForce={() => setShowConsentModal(false)} />

      {/* HEADER */}
      <header style={{ position: "sticky", top: 0, zIndex: 30, background: darkMode ? "rgba(5, 5, 5, 0.85)" : "rgba(255, 255, 255, 0.85)", backdropFilter: "blur(20px)", borderBottom: "1px solid var(--border-light)", padding: "16px" }}>
        <div style={{ maxWidth: "720px", margin: "0 auto", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
            <div style={{ width: "38px", height: "38px", borderRadius: "12px", background: "var(--accent-primary)", display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 900, color: "#fff", fontSize: "16px", boxShadow: "0 4px 14px var(--accent-glow)" }}>
              TM
            </div>
            <div>
              <div style={{ fontWeight: 800, fontSize: "17px", letterSpacing: "-0.02em" }}>TrustMesh</div>
              <div style={{ fontSize: "11px", color: "var(--text-secondary)", fontWeight: 500 }}>Security Intelligence</div>
            </div>
          </div>
          <div style={{ display: "flex", gap: "8px" }}>
            <select value={lang} onChange={(e) => setLang(e.target.value as LanguageCode)} style={{ padding: "8px 12px", borderRadius: "10px", border: "1px solid var(--border-light)", background: darkMode ? "var(--bg-surface)" : "#FFFFFF", color: darkMode ? "var(--text-primary)" : "#0F172A", fontSize: "12px", fontWeight: 700, cursor: "pointer", outline: "none" }}>
              <option value="ar">AR</option>
              <option value="en">EN</option>
              <option value="es">ES</option>
              <option value="vi">VI</option>
            </select>
            <button onClick={() => setDarkMode(!darkMode)} style={{ padding: "8px 12px", borderRadius: "10px", border: "1px solid var(--border-light)", background: darkMode ? "var(--bg-surface)" : "#FFFFFF", color: darkMode ? "var(--text-primary)" : "#0F172A", fontSize: "12px", cursor: "pointer", outline: "none" }}>
              {darkMode ? "☀️" : "🌙"}
            </button>
          </div>
        </div>
      </header>

      {/* MAIN CONTENT */}
      <main style={{ maxWidth: "720px", margin: "0 auto", padding: "24px 16px", display: "grid", gap: "20px" }} className="animate-fade-in">
        
        {/* 👇 هنا استخدمنا الدالة المثبتة */}
        <PiAuthGate 
          user={user} 
          onUserChange={setUser} 
          onSdkEnvironmentChange={handleSdkEnvironmentChange} 
          myProfile={myProfile} 
          lang={lang} 
          theme={darkMode ? "dark" : "light"} 
        />

        {/* KPI BENTO GRID */}
        <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: "12px" }}>
          {[
            { label: isAr ? "الفحوصات" : "Scans", value: stats.totalScans, color: "var(--accent-primary)" },
            { label: isAr ? "مرصود" : "Flagged", value: registrySummary.length, color: "var(--color-danger)" },
            { label: isAr ? "حراس" : "Guardians", value: stats.activeGuardians, color: "var(--color-safe)" },
          ].map((kpi, i) => (
            <div key={i} className="bento-card" style={{ padding: "16px 12px", textAlign: "center", background: darkMode ? "var(--bg-surface)" : "#FFFFFF", borderColor: darkMode ? "var(--border-light)" : "#E2E8F0" }}>
              <div style={{ fontWeight: 900, fontSize: "24px", color: kpi.color }}>{kpi.value}</div>
              <div style={{ fontSize: "12px", color: "var(--text-secondary)", marginTop: "4px", fontWeight: 600 }}>{kpi.label}</div>
            </div>
          ))}
        </div>

        {/* TAB: SCAN */}
        {activeTab === "scan" && (
          <section className="bento-card" style={{ display: "grid", gap: "20px", background: darkMode ? "var(--bg-surface)" : "#FFFFFF", borderColor: darkMode ? "var(--border-light)" : "#E2E8F0" }}>
            <div>
              <h1 style={{ margin: 0, fontSize: "22px", fontWeight: 800, letterSpacing: "-0.03em" }}>
                {isAr ? "افحص قبل التحويل" : "Verify Before Sending"}
              </h1>
              <p style={{ margin: "6px 0 0", fontSize: "14px", color: "var(--text-secondary)" }}>
                {isAr ? "فحص لحظي للمحافظ والروابط وسجلات البلوكشين." : "Real-time inspection of wallets, links, and on-chain records."}
              </p>
            </div>

            <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
              <button type="button" onClick={() => { setScanTarget("https://pinet.com"); setScanMemo(""); executeScan("https://pinet.com", ""); }} style={{ padding: "6px 12px", borderRadius: "999px", border: "1px solid var(--color-safe)", background: "rgba(0, 230, 118, 0.1)", color: "var(--color-safe)", fontSize: "12px", fontWeight: 700, cursor: "pointer" }}>
                {isAr ? "✅ نطاق آمن" : "✅ Safe Domain"}
              </button>
              <button type="button" onClick={() => { setScanTarget("https://pi-network-airdrop-claim.xyz"); setScanMemo("Claim your 314 Pi bonus reward now!"); executeScan("https://pi-network-airdrop-claim.xyz", "Claim your 314 Pi bonus reward now!"); }} style={{ padding: "6px 12px", borderRadius: "999px", border: "1px solid var(--color-danger)", background: "rgba(255, 61, 0, 0.1)", color: "var(--color-danger)", fontSize: "12px", fontWeight: 700, cursor: "pointer" }}>
                {isAr ? "⛔ تصيد" : "⛔ Phishing"}
              </button>
            </div>

            <form onSubmit={(e) => { e.preventDefault(); executeScan(scanTarget, scanMemo); }} style={{ display: "grid", gap: "16px" }}>
              <div>
                <label style={{ display: "block", fontSize: "13px", fontWeight: 600, marginBottom: "8px", color: "var(--text-secondary)" }}>{isAr ? "عنوان المحفظة أو الرابط" : "Wallet Address or URL"}</label>
                <input type="text" value={scanTarget} onChange={(e) => setScanTarget(e.target.value)} placeholder="G... / https://..." className="input-field" style={{ background: darkMode ? "var(--bg-main)" : "#F8FAFC", color: darkMode ? "var(--text-primary)" : "#0F172A" }} />
              </div>
              <div>
                <label style={{ display: "block", fontSize: "13px", fontWeight: 600, marginBottom: "8px", color: "var(--text-secondary)" }}>{isAr ? "رسالة المعاملة (Memo)" : "Memo (Optional)"}</label>
                <input type="text" value={scanMemo} onChange={(e) => setScanMemo(e.target.value)} placeholder="..." className="input-field" style={{ background: darkMode ? "var(--bg-main)" : "#F8FAFC", color: darkMode ? "var(--text-primary)" : "#0F172A" }} />
              </div>
              <button type="submit" disabled={scanLoading} className="btn-primary">
                {scanLoading ? (isAr ? "جاري الفحص..." : "Scanning...") : (isAr ? "بدء الفحص الشامل" : "Run Deep Scan")}
              </button>
            </form>

            {scanError && (<div style={{ padding: "14px", borderRadius: "14px", background: "rgba(255, 61, 0, 0.1)", border: "1px solid var(--color-danger)", color: "var(--color-danger)", fontSize: "14px", fontWeight: 600 }}>{scanError}</div>)}

            {scanResult && (
              <div style={{ background: darkMode ? "var(--bg-surface-hover)" : "#F8FAFC", borderRadius: "20px", padding: "20px", border: `1px solid ${scanResult.riskLevel === "malicious" ? "var(--color-danger)" : scanResult.riskLevel === "suspicious" ? "var(--color-warning)" : "var(--color-safe)"}`, display: "grid", gap: "16px", animation: "fadeIn 0.4s ease" }}>
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "12px" }}>
                  <div>
                    <div style={{ fontWeight: 800, fontSize: "18px", color: scanResult.riskLevel === "malicious" ? "var(--color-danger)" : scanResult.riskLevel === "suspicious" ? "var(--color-warning)" : "var(--color-safe)" }}>
                      {scanResult.riskLevel === "malicious" ? (isAr ? "⛔ خطر مرتفع" : "⛔ High Risk") : scanResult.riskLevel === "suspicious" ? (isAr ? "⚠️ يتطلب الحذر" : "⚠️ Caution") : (isAr ? "✅ آمن" : "✅ Safe")}
                    </div>
                    <div style={{ fontSize: "13px", color: "var(--text-secondary)", marginTop: "4px", wordBreak: "break-all", fontFamily: "monospace" }}>{scanResult.target}</div>
                  </div>
                  <div style={{ position: "relative", width: "70px", height: "70px", display: "flex", alignItems: "center", justifyContent: "center" }}>
                    <svg width="70" height="70" style={{ transform: "rotate(-90deg)" }}>
                      <circle cx="35" cy="35" r="26" stroke={darkMode ? "var(--bg-main)" : "#E2E8F0"} strokeWidth="6" fill="transparent" />
                      <circle cx="35" cy="35" r="26" stroke={scanResult.riskLevel === "malicious" ? "var(--color-danger)" : scanResult.riskLevel === "suspicious" ? "var(--color-warning)" : "var(--color-safe)"} strokeWidth="6" strokeDasharray={ringCircumference} strokeDashoffset={ringCircumference - (numericSafetyScore / 100) * ringCircumference} strokeLinecap="round" fill="transparent" style={{ transition: "stroke-dashoffset 1s ease-out" }} />
                    </svg>
                    <span style={{ position: "absolute", fontWeight: 900, fontSize: "15px" }}>{numericSafetyScore}%</span>
                  </div>
                </div>
                <div style={{ display: "grid", gap: "8px" }}>
                  {(scanResult.reasons || []).map((r, i) => (
                    <div key={i} style={{ display: "flex", gap: "10px", fontSize: "14px", lineHeight: 1.6, color: darkMode ? "var(--text-primary)" : "#0F172A", background: darkMode ? "var(--bg-main)" : "#FFFFFF", padding: "12px", borderRadius: "12px", border: "1px solid var(--border-light)" }}>
                      <span style={{ color: "var(--accent-primary)", fontWeight: "bold" }}>•</span> <span>{r}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>
        )}

        {/* TAB: APPS */}
        {activeTab === "apps" && (<div style={{ animation: "fadeIn 0.3s ease" }}><AppReputationHub user={user} lang={lang} darkMode={darkMode} /></div>)}

        {/* TAB: REPORTS */}
        {activeTab === "reports" && (
          <section style={{ display: "grid", gap: "20px", animation: "fadeIn 0.3s ease" }}>
            <div className="bento-card" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "10px", background: darkMode ? "var(--bg-surface)" : "#FFFFFF", borderColor: darkMode ? "var(--border-light)" : "#E2E8F0" }}>
              <div>
                <h2 style={{ margin: 0, fontSize: "18px", fontWeight: 800 }}>{isAr ? "سجل البلاغات" : "Threat Registry"}</h2>
                <div style={{ fontSize: "13px", color: "var(--text-secondary)", marginTop: "4px" }}>{isAr ? "بلاغات موثقة بالأدلة." : "Evidence-backed reports."}</div>
              </div>
              <button type="button" onClick={() => setShowNewReportForm(!showNewReportForm)} className="btn-primary" style={{ padding: "10px 16px", fontSize: "14px" }}>{showNewReportForm ? (isAr ? "إلغاء" : "Cancel") : (isAr ? "+ بلاغ" : "+ Report")}</button>
            </div>

            {showNewReportForm && (
              <form onSubmit={handleSubmitReport} className="bento-card" style={{ display: "grid", gap: "16px", background: darkMode ? "var(--bg-surface)" : "#FFFFFF", borderColor: darkMode ? "var(--border-light)" : "#E2E8F0" }}>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px" }}>
                  <button type="button" onClick={() => setReportTargetType("wallet")} style={{ padding: "12px", borderRadius: "12px", border: `1px solid ${reportTargetType === "wallet" ? "var(--accent-primary)" : "var(--border-light)"}`, background: reportTargetType === "wallet" ? "rgba(0, 102, 255, 0.1)" : (darkMode ? "var(--bg-main)" : "#F8FAFC"), color: reportTargetType === "wallet" ? "var(--accent-primary)" : "var(--text-secondary)", fontWeight: 700, fontSize: "14px", cursor: "pointer" }}>{isAr ? "محفظة Pi" : "Pi Wallet"}</button>
                  <button type="button" onClick={() => setReportTargetType("url")} style={{ padding: "12px", borderRadius: "12px", border: `1px solid ${reportTargetType === "url" ? "var(--accent-primary)" : "var(--border-light)"}`, background: reportTargetType === "url" ? "rgba(0, 102, 255, 0.1)" : (darkMode ? "var(--bg-main)" : "#F8FAFC"), color: reportTargetType === "url" ? "var(--accent-primary)" : "var(--text-secondary)", fontWeight: 700, fontSize: "14px", cursor: "pointer" }}>{isAr ? "رابط تصيّد" : "Phishing URL"}</button>
                </div>
                <input type="text" value={reportSuspect} onChange={(e) => setReportSuspect(e.target.value)} placeholder={isAr ? "الهدف..." : "Target..."} className="input-field" style={{ background: darkMode ? "var(--bg-main)" : "#F8FAFC", color: darkMode ? "var(--text-primary)" : "#0F172A" }} />
                <textarea rows={3} value={reportSummary} onChange={(e) => setReportSummary(e.target.value)} placeholder={isAr ? "وصف الواقعة..." : "Summary..."} className="input-field" style={{ resize: "vertical", background: darkMode ? "var(--bg-main)" : "#F8FAFC", color: darkMode ? "var(--text-primary)" : "#0F172A" }} />
                <button type="submit" disabled={reportSubmitting} className="btn-primary">{reportSubmitting ? "..." : (isAr ? "إرسال البلاغ" : "Submit")}</button>
                {reportFeedback && (<div style={{ color: reportFeedback.type === "success" ? "var(--color-safe)" : "var(--color-danger)", fontSize: "14px", fontWeight: 600 }}>{reportFeedback.text}</div>)}
              </form>
            )}

            {reportsLoading ? (<div style={{ textAlign: "center", padding: "40px", color: "var(--text-secondary)" }}>Loading...</div>) : (
              <div style={{ display: "grid", gap: "12px" }}>
                {filteredReports.map((rep, idx) => {
                  const tierBadge = getTierDisplay(rep.reporterTier as CredibilityTier | undefined);
                  return (
                    <div key={idx} className="bento-card" style={{ background: darkMode ? "var(--bg-surface)" : "#FFFFFF", borderColor: darkMode ? "var(--border-light)" : "#E2E8F0" }}>
                      <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "12px" }}>
                        <span style={{ fontSize: "12px", fontWeight: 800, color: rep.verificationStatus === "on_chain_verified" ? "var(--color-safe)" : "var(--color-warning)" }}>
                          {rep.verificationStatus === "on_chain_verified" ? "✓ Verified" : "⏳ Pending"}
                        </span>
                        <span style={{ fontSize: "12px", color: "var(--text-secondary)" }}>{String(rep.incidentDate || rep.createdAt || "")}</span>
                      </div>
                      <div style={{ fontFamily: "monospace", color: "var(--color-danger)", background: "rgba(255, 61, 0, 0.05)", padding: "12px", borderRadius: "10px", marginBottom: "12px", wordBreak: "break-all" }}>{String(rep.suspectWalletOrUrl || rep.target || "")}</div>
                      <p style={{ fontSize: "14px", lineHeight: 1.6, color: darkMode ? "var(--text-primary)" : "#0F172A" }}>{String(rep.summary || rep.description || "")}</p>
                      <div style={{ borderTop: "1px solid var(--border-light)", paddingTop: "12px", marginTop: "12px", fontSize: "12px", color: "var(--text-secondary)" }}>
                        {rep.reporterAlias} • <span style={{ color: tierBadge.color }}>{tierBadge.title}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {/* TAB: TRUST */}
        {activeTab === "trust" && (
          <section className="bento-card" style={{ display: "grid", gap: "16px", background: darkMode ? "var(--bg-surface)" : "#FFFFFF", borderColor: darkMode ? "var(--border-light)" : "#E2E8F0" }}>
            <h2 style={{ fontSize: "18px", fontWeight: 800 }}>{isAr ? "مركز المصداقية" : "Credibility Center"}</h2>
            <input type="text" value={trustQuery} onChange={(e) => setTrustQuery(e.target.value)} placeholder="Pioneer #4594..." className="input-field" style={{ background: darkMode ? "var(--bg-main)" : "#F8FAFC", color: darkMode ? "var(--text-primary)" : "#0F172A" }} />
            <button type="button" onClick={handleTrustSearch} className="btn-primary">{isAr ? "بحث" : "Search"}</button>
            {trustResult && (
              <div style={{ background: darkMode ? "var(--bg-main)" : "#F8FAFC", borderRadius: "16px", padding: "16px", fontSize: "14px", display: "grid", gap: "10px", border: `1px solid ${darkMode ? "var(--border-light)" : "#E2E8F0"}` }}>
                 {trustResult.kind === "reporter" ? (
                    <><div style={{ fontWeight: 800, fontSize: "16px" }}>{String(trustResult.alias)} — <span style={{ color: trustResult.isFlaggedSpammer ? "var(--color-danger)" : "var(--color-safe)" }}>{String(trustResult.credibilityScore)}%</span></div></>
                  ) : trustResult.kind === "target" ? (
                    <><div style={{ fontWeight: 800, color: "var(--color-danger)" }}>{isAr ? "هدف مرصود" : "Flagged Target"}</div></>
                  ) : (<div style={{ color: "var(--text-secondary)" }}>{isAr ? "نظيف." : "Clean."}</div>)}
              </div>
            )}
          </section>
        )}

        {/* TAB: SETTINGS */}
        {activeTab === "settings" && (
          <section className="bento-card" style={{ display: "grid", gap: "20px", background: darkMode ? "var(--bg-surface)" : "#FFFFFF", borderColor: darkMode ? "var(--border-light)" : "#E2E8F0" }}>
            <h2 style={{ fontSize: "18px", fontWeight: 800 }}>{isAr ? "الإعدادات" : "Settings"}</h2>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <span style={{ fontWeight: 600 }}>{isAr ? "سياسة الخصوصية" : "Privacy Policy"}</span>
              <a href="/privacy" target="_blank" style={{ color: "var(--accent-primary)", textDecoration: "none", fontWeight: 700 }}>{isAr ? "عرض" : "View"}</a>
            </div>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <span style={{ fontWeight: 600 }}>{isAr ? "شروط الاستخدام" : "Terms of Service"}</span>
              <a href="/terms" target="_blank" style={{ color: "var(--accent-primary)", textDecoration: "none", fontWeight: 700 }}>{isAr ? "عرض" : "View"}</a>
            </div>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <span style={{ fontWeight: 600 }}>{isAr ? "ميثاق الأمان" : "Safety Charter"}</span>
              <button type="button" onClick={() => setShowConsentModal(true)} style={{ background: "transparent", border: "none", color: "var(--accent-primary)", fontWeight: 700, cursor: "pointer" }}>{isAr ? "عرض" : "View"}</button>
            </div>
          </section>
        )}
      </main>

      {/* FIXED BOTTOM NAVIGATION */}
      <nav style={{ position: "fixed", bottom: 0, left: 0, right: 0, zIndex: 40, background: darkMode ? "rgba(5, 5, 5, 0.9)" : "rgba(255, 255, 255, 0.9)", backdropFilter: "blur(20px)", borderTop: "1px solid var(--border-light)", padding: "12px 6px 24px" }}>
        <div style={{ maxWidth: "720px", margin: "0 auto", display: "grid", gridTemplateColumns: "repeat(5, 1fr)", gap: "4px" }}>
          {([
            { id: "scan", icon: <Icons.Scan />, ar: "الفحص", en: "Scan" },
            { id: "apps", icon: <Icons.Apps />, ar: "التطبيقات", en: "Apps" },
            { id: "reports", icon: <Icons.Reports />, ar: "البلاغات", en: "Reports" },
            { id: "trust", icon: <Icons.Trust />, ar: "المصداقية", en: "Trust" },
            { id: "settings", icon: <Icons.Settings />, ar: "الإعدادات", en: "Settings" },
          ] as const).map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button key={tab.id} type="button" onClick={() => setActiveTab(tab.id)} style={{ border: "none", background: "transparent", color: active ? "var(--accent-primary)" : "var(--text-muted)", display: "flex", flexDirection: "column", alignItems: "center", gap: "6px", cursor: "pointer", transition: "color 0.2s" }}>
                {tab.icon}
                <span style={{ fontSize: "11px", fontWeight: active ? 800 : 600 }}>{isAr ? tab.ar : tab.en}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
