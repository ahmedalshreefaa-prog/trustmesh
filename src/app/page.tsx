// Updated: 2026-12-11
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

async function compressImageFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxDim = 900;
        let width = img.width;
        let height = img.height;
        if (width > maxDim || height > maxDim) {
          if (width > height) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          } else {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (!ctx) return reject(new Error("Canvas unavailable"));
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL("image/jpeg", 0.68));
      };
      img.onerror = () => reject(new Error("Invalid image"));
      img.src = String(reader.result || "");
    };
    reader.onerror = () => reject(new Error("File read failed"));
    reader.readAsDataURL(file);
  });
}

// Premium Minimal SVG Icons
const Icons = {
  Scan: () => <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>,
  Apps: () => <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/></svg>,
  Reports: () => <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/><polyline points="10 9 9 9 8 9"/></svg>,
  Trust: () => <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="M12 8v8"/><path d="M8 12h8"/></svg>,
  Settings: () => <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>,
  Search: () => <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>,
  ShieldCheck: () => <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="m9 12 2 2 4-4"/></svg>,
  Alert: () => <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>,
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
  const [showScoreGuide, setShowScoreGuide] = useState<boolean>(false);
  const [shareCopied, setShareCopied] = useState<boolean>(false);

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
  const [previewImageModal, setPreviewImageModal] = useState<string | null>(null);

  const [trustQuery, setTrustQuery] = useState<string>("");
  const [trustLoading, setTrustLoading] = useState<boolean>(false);
  const [trustResult, setTrustResult] = useState<Record<string, unknown> | null>(null);
  const [disputeTarget, setDisputeTarget] = useState<string>("");
  const [disputeReason, setDisputeReason] = useState<string>("");
  const [disputeStatus, setDisputeStatus] = useState<string | null>(null);
  const [openLegalDoc, setOpenLegalDoc] = useState<"privacy" | "terms" | "scoring" | null>("scoring");

  const isAr = lang === "ar";
  const isEs = lang === "es";
  const isVi = lang === "vi";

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

  const handlePasteTarget = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (text) setScanTarget(text.trim());
    } catch {}
  };

  const executeScan = async (targetVal: string, memoVal: string) => {
    const cleanTarget = targetVal.trim();
    const cleanMemo = memoVal.trim();
    if (!cleanTarget && !cleanMemo) {
      setScanError(isAr ? "أدخل عنوان محفظة Pi أو رابط موقع أو نص Memo للفحص." : "Enter a Pi wallet address, website URL, or Memo text to scan.");
      return;
    }
    setScanLoading(true);
    setScanError(null);
    setScanResult(null);
    setShareCopied(false);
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
        setScanError(data?.error || (isAr ? "تعذر إتمام الفحص حالياً." : "Unable to complete scan."));
        return;
      }
      setScanResult(data as ThreatScanResult);
      setStats((prev) => ({ ...prev, totalScans: prev.totalScans + 1 }));
    } catch {
      setScanError(isAr ? "حدث خطأ في الاتصال بالشبكة أثناء الفحص." : "Network error occurred during scan.");
    } finally {
      setScanLoading(false);
    }
  };

  const handleRunScan = async (e: React.FormEvent) => { e.preventDefault(); await executeScan(scanTarget, scanMemo); };
  const handleQuickDemoScan = async (demoTarget: string, demoMemo: string) => { setScanTarget(demoTarget); setScanMemo(demoMemo); await executeScan(demoTarget, demoMemo); };

  const handleShareAlert = async () => {
    if (!scanResult) return;
    const statusText = scanResult.riskLevel === "malicious" ? (isAr ? "⛔ تحذير أمان مرتفع" : "⛔ High Security Warning") : scanResult.riskLevel === "suspicious" ? (isAr ? "⚠️ تنبيه حذر" : "⚠️ Caution Alert") : (isAr ? "✅ نتيجة فحص آمنة" : "✅ Clean Security Check");
    const firstReason = scanResult.reasons?.[0] || "";
    const msg = isAr ? `${statusText} عبر TrustMesh:\nالهدف: ${scanResult.target}\nمؤشر الأمان: ${scanResult.safetyScore}%\n${firstReason}\nافحص قبل التحويل عبر: https://trustmesh-security.vercel.app` : `${statusText} via TrustMesh:\nTarget: ${scanResult.target}\nSafety Score: ${scanResult.safetyScore}%\n${firstReason}\nVerify before sending: https://trustmesh-security.vercel.app`;
    try {
      if (navigator.share) await navigator.share({ title: "TrustMesh Security Alert", text: msg });
      else { await navigator.clipboard.writeText(msg); setShareCopied(true); setTimeout(() => setShareCopied(false), 2500); }
    } catch {}
  };

  const handleEvidenceFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressImageFile(file);
      setReportImage(compressed);
    } catch {
      setReportFeedback({ type: "error", text: isAr ? "تعذر معالجة الصورة. اختر صورة بصيغة PNG أو JPG." : "Could not process image. Please choose a PNG or JPG file." });
    }
  };

  const handleSubmitReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user?.accessToken) { setReportFeedback({ type: "error", text: isAr ? "يرجى ربط حساب Pi أولاً لإرسال بلاغ موثق." : "Please connect your Pi account to submit a report." }); return; }
    if (!reportSuspect.trim() || !reportSummary.trim()) { setReportFeedback({ type: "error", text: isAr ? "أدخل عنوان المحفظة أو الرابط ووصف الواقعة." : "Please enter the suspect target and incident summary." }); return; }
    setReportSubmitting(true); setReportFeedback(null);
    try {
      const res = await fetch("/api/reports", {
        method: "POST",
        headers: { "Content-Type": "application/json", "Authorization": `Bearer ${user.accessToken}` },
        body: JSON.stringify({ targetType: reportTargetType, suspectWalletOrUrl: reportSuspect.trim(), incidentDate: reportDate, txHash: reportTxHash.trim() || undefined, summary: reportSummary.trim(), evidenceImage: reportImage || undefined }),
      });
      const data = await res.json();
      if (!res.ok) { setReportFeedback({ type: "error", text: res.status === 409 ? (isAr ? "لقد أبلغت عن هذا الهدف مسبقاً." : "You have already reported this target.") : data?.error || (isAr ? "تعذر إرسال البلاغ." : "Failed to submit report.") }); return; }
      setReportSuspect(""); setReportTxHash(""); setReportSummary(""); setReportImage(null);
      setReportFeedback({ type: "success", text: data?.verificationStatus === "on_chain_verified" ? (isAr ? "✅ تم اعتماد البلاغ وتأكيد دليل المعاملة بنجاح!" : "✅ Report verified with on-chain proof!") : (isAr ? "✅ تم استلام البلاغ وإدراجه للمراجعة." : "✅ Report submitted for review.") });
      await loadData();
    } catch { setReportFeedback({ type: "error", text: isAr ? "خطأ في الشبكة أثناء إرسال البلاغ." : "Network error while submitting report." }); } 
    finally { setReportSubmitting(false); }
  };

  const handleWithdrawOwnReport = async (reportId: string) => {
    if (!user?.accessToken) return;
    try {
      const res = await fetch(`/api/reports?reportId=${encodeURIComponent(reportId)}`, { method: "DELETE", headers: { Authorization: `Bearer ${user.accessToken}` } });
      if (res.ok) await loadData();
    } catch {}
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

  const handleSubmitDispute = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!disputeTarget.trim() || !disputeReason.trim()) return;
    setDisputeStatus(null);
    try {
      const res = await fetch("/api/reputation", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ target: disputeTarget.trim(), reason: disputeReason.trim() }) });
      const data = await res.json();
      if (res.ok) { setDisputeTarget(""); setDisputeReason(""); setDisputeStatus(isAr ? `تم تسجيل الاعتراض برقم ${data.disputeId}.` : `Dispute recorded ID ${data.disputeId}.`); }
    } catch {}
  };

  // High-End Web3 Palette
  const accentGold = "#F59E0B";
  const accentPurple = "#8B5CF6";
  const textMain = darkMode ? "#F8FAFC" : "#0F172A";
  const textSub = darkMode ? "#94A3B8" : "#64748B";
  const borderCol = darkMode ? "rgba(255, 255, 255, 0.08)" : "rgba(0, 0, 0, 0.06)";
  const bgInput = darkMode ? "rgba(11, 15, 25, 0.6)" : "#F1F5F9";

  const getTierDisplay = (tier?: CredibilityTier) => {
    switch (tier) {
      case "verified_sentinel": return { title: isAr ? "حارس معتمد" : "Verified Sentinel", color: "#FBBF24", bg: "rgba(245, 158, 11, 0.15)" };
      case "trusted_guardian": return { title: isAr ? "مُبلِّغ موثوق" : "Trusted Guardian", color: "#10B981", bg: "rgba(16, 185, 129, 0.15)" };
      case "low_credibility": return { title: isAr ? "مصداقية منخفضة" : "Low Credibility", color: "#EF4444", bg: "rgba(239, 68, 68, 0.15)" };
      default: return { title: isAr ? "رائد نشط" : "Active Pioneer", color: "#38BDF8", bg: "rgba(56, 189, 248, 0.15)" };
    }
  };

  const filteredReports = reports.filter((r) => {
    if (reportFilter === "verified") return r.verificationStatus === "on_chain_verified" || r.verificationStatus === "community_verified";
    if (reportFilter === "pending") return r.verificationStatus === "pending_review";
    return true;
  });

  const chainTxCount = scanResult && typeof scanResult.chain === "object" && scanResult.chain !== null ? Number((scanResult.chain as Record<string, unknown>).recentTxCount ?? 0) : null;
  const numericSafetyScore = Number(scanResult?.safetyScore ?? 100);
  const ringCircumference = 2 * Math.PI * 26;
  const ringOffset = ringCircumference - (Math.max(0, Math.min(100, numericSafetyScore)) / 100) * ringCircumference;

  return (
    <div style={{ minHeight: "100vh", color: textMain, paddingBottom: "100px", transition: "color 0.3s ease" }}>
      
      {/* Mesh Gradient Background */}
      <div style={{ position: "fixed", top: 0, left: 0, right: 0, bottom: 0, zIndex: -1, background: darkMode ? "radial-gradient(circle at 15% 10%, rgba(139, 92, 246, 0.12) 0%, transparent 40%), radial-gradient(circle at 85% 90%, rgba(245, 158, 11, 0.08) 0%, transparent 40%), #0B0F19" : "radial-gradient(circle at 15% 10%, rgba(139, 92, 246, 0.05) 0%, transparent 40%), #F8FAFC" }} />

      <ConsentDisclaimerGate lang={lang} darkMode={darkMode} forceOpen={showConsentModal} onCloseForce={() => setShowConsentModal(false)} />

      {/* Premium Header */}
      <header style={{ position: "sticky", top: 0, zIndex: 30, background: darkMode ? "rgba(11, 15, 25, 0.7)" : "rgba(255, 255, 255, 0.7)", backdropFilter: "blur(20px)", WebkitBackdropFilter: "blur(20px)", borderBottom: `1px solid ${borderCol}`, padding: "12px 16px" }}>
        <div style={{ maxWidth: "720px", margin: "0 auto", display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
            <div style={{ width: "40px", height: "40px", borderRadius: "12px", background: `linear-gradient(135deg, ${accentGold} 0%, ${accentPurple} 100%)`, display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 900, color: "#fff", fontSize: "15px", boxShadow: "0 8px 20px -6px rgba(139, 92, 246, 0.4)" }}>
              TM
            </div>
            <div>
              <div style={{ fontWeight: 900, fontSize: "17px", letterSpacing: "-0.02em", display: "flex", alignItems: "center", gap: "6px" }}>
                TrustMesh <span style={{ fontSize: "9px", padding: "2px 6px", borderRadius: "6px", background: "rgba(139, 92, 246, 0.15)", color: accentPurple, border: `1px solid rgba(139, 92, 246, 0.3)` }}>PRO</span>
              </div>
              <div style={{ fontSize: "11px", color: textSub, fontWeight: 500 }}>Pi Ecosystem Shield</div>
            </div>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
            <select aria-label="Language" value={lang} onChange={(e) => setLang(e.target.value as LanguageCode)} style={{ padding: "6px 10px", borderRadius: "10px", border: `1px solid ${borderCol}`, background: bgInput, color: textMain, fontSize: "12px", fontWeight: 700, cursor: "pointer", outline: "none" }}>
              <option value="ar">AR</option>
              <option value="en">EN</option>
            </select>
            <button type="button" onClick={() => setDarkMode((prev) => !prev)} aria-label="Toggle Theme" style={{ width: "34px", height: "34px", borderRadius: "10px", border: `1px solid ${borderCol}`, background: bgInput, color: textMain, fontSize: "14px", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center" }}>
              {darkMode ? "☀️" : "🌙"}
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Area */}
      <main style={{ maxWidth: "720px", margin: "0 auto", padding: "24px 16px", display: "grid", gap: "20px" }}>
        
        <PiAuthGate user={user} onUserChange={setUser} onSdkEnvironmentChange={(inPi) => setIsExternalBrowser(!inPi)} myProfile={myProfile} lang={lang} theme={darkMode ? "dark" : "light"} />

        {/* Stats Grid */}
        <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: "12px" }}>
          {[
            { label: isAr ? "عملية فحص" : "Scans", value: stats.totalScans, color: accentGold },
            { label: isAr ? "هدف مرصود" : "Flagged", value: registrySummary.length, color: "#EF4444" },
            { label: isAr ? "حارس نشط" : "Guardians", value: stats.activeGuardians, color: "#10B981" },
          ].map((kpi, i) => (
            <div key={i} className="glass" style={{ borderRadius: "16px", padding: "16px 12px", textAlign: "center" }}>
              <div style={{ fontWeight: 900, fontSize: "22px", color: kpi.color, letterSpacing: "-0.05em" }}>{kpi.value}</div>
              <div style={{ fontSize: "11px", color: textSub, marginTop: "4px", fontWeight: 600 }}>{kpi.label}</div>
            </div>
          ))}
        </div>

        {/* TAB 1: SCAN */}
        {activeTab === "scan" && (
          <section className="glass" style={{ borderRadius: "24px", padding: "24px", display: "grid", gap: "20px", animation: "fadeIn 0.3s ease-out" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "10px" }}>
              <div>
                <div style={{ display: "inline-flex", alignItems: "center", gap: "6px", fontSize: "11px", fontWeight: 800, padding: "4px 10px", borderRadius: "999px", background: "rgba(16, 185, 129, 0.15)", color: "#34D399", marginBottom: "8px" }}>
                  <span style={{ width: "6px", height: "6px", borderRadius: "50%", background: "#34D399" }}></span> Live Engine
                </div>
                <h1 style={{ margin: 0, fontSize: "22px", fontWeight: 900, letterSpacing: "-0.03em" }}>
                  {isAr ? "افحص قبل ما تحوّل" : "Verify Before You Send"}
                </h1>
                <p style={{ margin: "6px 0 0", fontSize: "13.5px", color: textSub, lineHeight: 1.5, maxWidth: "400px" }}>
                  {isAr ? "تحليل لحظي للمعاملات، كشف التصيد في الـ Memo، ومطابقة سجل البلاغات الموثقة." : "Real-time on-chain inspection and verified threat matching."}
                </p>
              </div>
            </div>

            <form onSubmit={handleRunScan} style={{ display: "grid", gap: "16px" }}>
              <div>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "8px" }}>
                  <label style={{ fontSize: "13px", fontWeight: 700 }}>{isAr ? "العنوان أو الرابط" : "Address or URL"}</label>
                  <button type="button" onClick={handlePasteTarget} style={{ background: "rgba(139, 92, 246, 0.15)", border: "none", borderRadius: "8px", padding: "4px 10px", color: accentPurple, fontSize: "11px", fontWeight: 800, cursor: "pointer" }}>{isAr ? "لصق" : "Paste"}</button>
                </div>
                <input type="text" value={scanTarget} onChange={(e) => setScanTarget(e.target.value)} placeholder={isAr ? "G... أو https://..." : "G... or https://..."} style={{ width: "100%", boxSizing: "border-box", padding: "16px", borderRadius: "14px", border: `1px solid ${borderCol}`, background: bgInput, color: textMain, fontSize: "15px", outline: "none", transition: "border 0.2s" }} />
              </div>

              <div>
                <label style={{ display: "block", fontSize: "13px", fontWeight: 700, marginBottom: "8px" }}>{isAr ? "رسالة المعاملة (Memo)" : "Memo"}</label>
                <input type="text" value={scanMemo} onChange={(e) => setScanMemo(e.target.value)} placeholder={isAr ? "اختياري..." : "Optional..."} style={{ width: "100%", boxSizing: "border-box", padding: "16px", borderRadius: "14px", border: `1px solid ${borderCol}`, background: bgInput, color: textMain, fontSize: "15px", outline: "none" }} />
              </div>

              <button type="submit" disabled={scanLoading} style={{ padding: "18px", borderRadius: "16px", border: "none", background: `linear-gradient(135deg, ${accentGold} 0%, #EA580C 100%)`, color: "#fff", fontWeight: 900, fontSize: "16px", cursor: scanLoading ? "wait" : "pointer", opacity: scanLoading ? 0.8 : 1, boxShadow: "0 12px 30px -10px rgba(245, 158, 11, 0.6)", transition: "transform 0.1s", transform: scanLoading ? "scale(0.98)" : "scale(1)" }}>
                {scanLoading ? (isAr ? "جاري التحليل..." : "Analyzing...") : (isAr ? "بدء الفحص الشامل" : "Run Deep Scan")}
              </button>
            </form>

            {scanError && (<div style={{ padding: "14px", borderRadius: "14px", background: "rgba(239, 68, 68, 0.1)", border: "1px solid rgba(239, 68, 68, 0.3)", color: "#FCA5A5", fontSize: "13.5px", fontWeight: 600 }}>{scanError}</div>)}

            {scanResult && (
              <div style={{ background: bgInput, borderRadius: "20px", padding: "20px", border: `1px solid ${scanResult.riskLevel === "malicious" ? "rgba(239,68,68,0.4)" : scanResult.riskLevel === "suspicious" ? "rgba(245,158,11,0.4)" : "rgba(16,185,129,0.4)"}`, display: "grid", gap: "16px", animation: "fadeIn 0.4s ease-out" }}>
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "12px" }}>
                  <div>
                    <div style={{ fontWeight: 900, fontSize: "18px", color: scanResult.riskLevel === "malicious" ? "#EF4444" : scanResult.riskLevel === "suspicious" ? "#F59E0B" : "#10B981" }}>
                      {scanResult.riskLevel === "malicious" ? (isAr ? "⛔ خطر مرتفع" : "⛔ High Risk") : scanResult.riskLevel === "suspicious" ? (isAr ? "⚠️ يتطلب الحذر" : "⚠️ Caution") : (isAr ? "✅ آمن" : "✅ Safe")}
                    </div>
                    <div style={{ fontSize: "12.5px", color: textSub, marginTop: "6px", wordBreak: "break-all", fontFamily: "monospace" }}>{scanResult.target}</div>
                  </div>
                  <div style={{ position: "relative", width: "70px", height: "70px", flexShrink: 0, display: "flex", alignItems: "center", justifyContent: "center" }}>
                    <svg width="70" height="70" style={{ transform: "rotate(-90deg)" }}>
                      <circle cx="35" cy="35" r="28" stroke={darkMode ? "#1E293B" : "#E2E8F0"} strokeWidth="6" fill="transparent" />
                      <circle cx="35" cy="35" r="28" stroke={scanResult.riskLevel === "malicious" ? "#EF4444" : scanResult.riskLevel === "suspicious" ? "#F59E0B" : "#10B981"} strokeWidth="6" strokeDasharray={ringCircumference} strokeDashoffset={ringOffset} strokeLinecap="round" fill="transparent" style={{ transition: "stroke-dashoffset 1.5s ease-out" }} />
                    </svg>
                    <span style={{ position: "absolute", fontWeight: 900, fontSize: "15px" }}>{numericSafetyScore}%</span>
                  </div>
                </div>
                <div style={{ display: "grid", gap: "10px" }}>
                  {(scanResult.reasons || []).map((r, i) => (
                    <div key={i} style={{ display: "flex", gap: "8px", fontSize: "13.5px", lineHeight: 1.6, color: textMain, background: "rgba(255,255,255,0.03)", padding: "10px 12px", borderRadius: "10px" }}>
                      <span style={{ color: accentGold }}>•</span> <span>{r}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>
        )}

        {/* TAB 2: APPS */}
        {activeTab === "apps" && (<div style={{ animation: "fadeIn 0.3s ease-out" }}><AppReputationHub user={user} lang={lang} darkMode={darkMode} /></div>)}

        {/* TAB 3: REPORTS */}
        {activeTab === "reports" && (
          <section style={{ display: "grid", gap: "20px", animation: "fadeIn 0.3s ease-out" }}>
            <div className="glass" style={{ borderRadius: "20px", padding: "20px", display: "flex", justifyContent: "space-between", alignItems: "center", gap: "10px" }}>
              <div>
                <h2 style={{ margin: 0, fontSize: "18px", fontWeight: 900 }}>{isAr ? "سجل البلاغات" : "Threat Registry"}</h2>
                <div style={{ fontSize: "12.5px", color: textSub, marginTop: "4px" }}>{isAr ? "بلاغات موثقة بالأدلة على البلوكشين." : "Evidence-backed reports."}</div>
              </div>
              <button type="button" onClick={() => setShowNewReportForm((prev) => !prev)} style={{ padding: "10px 18px", borderRadius: "12px", border: "none", background: accentGold, color: "#111827", fontWeight: 800, fontSize: "13px", cursor: "pointer" }}>{showNewReportForm ? (isAr ? "إلغاء" : "Cancel") : (isAr ? "+ بلاغ" : "+ Report")}</button>
            </div>

            {showNewReportForm && (
              <form onSubmit={handleSubmitReport} className="glass" style={{ borderRadius: "20px", padding: "20px", display: "grid", gap: "14px" }}>
                <div style={{ fontWeight: 800, fontSize: "16px" }}>{isAr ? "تقديم بلاغ جديد" : "Submit Report"}</div>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px" }}>
                  <button type="button" onClick={() => setReportTargetType("wallet")} style={{ padding: "12px", borderRadius: "12px", border: `1px solid ${borderCol}`, background: reportTargetType === "wallet" ? "rgba(245,158,11,0.15)" : bgInput, color: textMain, fontWeight: 700, fontSize: "13px", cursor: "pointer" }}>{isAr ? "محفظة Pi" : "Pi Wallet"}</button>
                  <button type="button" onClick={() => setReportTargetType("url")} style={{ padding: "12px", borderRadius: "12px", border: `1px solid ${borderCol}`, background: reportTargetType === "url" ? "rgba(245,158,11,0.15)" : bgInput, color: textMain, fontWeight: 700, fontSize: "13px", cursor: "pointer" }}>{isAr ? "رابط تصيّد" : "Phishing URL"}</button>
                </div>
                <input type="text" value={reportSuspect} onChange={(e) => setReportSuspect(e.target.value)} placeholder={reportTargetType === "wallet" ? "G..." : "https://..."} style={{ width: "100%", boxSizing: "border-box", padding: "14px", borderRadius: "12px", border: `1px solid ${borderCol}`, background: bgInput, color: textMain, fontSize: "14px", outline: "none" }} />
                <textarea rows={3} value={reportSummary} onChange={(e) => setReportSummary(e.target.value)} placeholder={isAr ? "اشرح تفاصيل الواقعة..." : "Describe the incident..."} style={{ width: "100%", boxSizing: "border-box", padding: "14px", borderRadius: "12px", border: `1px solid ${borderCol}`, background: bgInput, color: textMain, fontSize: "14px", resize: "vertical", outline: "none" }} />
                <button type="submit" disabled={reportSubmitting} style={{ padding: "16px", borderRadius: "14px", border: "none", background: accentGold, color: "#111827", fontWeight: 800, fontSize: "15px", cursor: reportSubmitting ? "wait" : "pointer" }}>{reportSubmitting ? "..." : (isAr ? "إرسال البلاغ" : "Submit")}</button>
              </form>
            )}

            <div style={{ display: "flex", gap: "10px", flexWrap: "wrap" }}>
              {([{ id: "all", ar: "الكل", en: "All" }, { id: "verified", ar: "مؤكدة", en: "Verified" }, { id: "pending", ar: "قيد المراجعة", en: "Pending" }] as const).map((f) => (
                <button key={f.id} type="button" onClick={() => setReportFilter(f.id)} style={{ padding: "8px 18px", borderRadius: "999px", border: `1px solid ${borderCol}`, background: reportFilter === f.id ? accentGold : "transparent", color: reportFilter === f.id ? "#111827" : textSub, fontWeight: 700, fontSize: "13px", cursor: "pointer" }}>{isAr ? f.ar : f.en}</button>
              ))}
            </div>

            {reportsLoading ? (
              <div style={{ textAlign: "center", padding: "40px", color: textSub }}>{isAr ? "جاري التحميل..." : "Loading..."}</div>
            ) : filteredReports.length === 0 ? (
              <div className="glass" style={{ borderRadius: "20px", padding: "40px", textAlign: "center", color: textSub }}>{isAr ? "لا توجد بلاغات." : "No reports found."}</div>
            ) : (
              <div style={{ display: "grid", gap: "14px" }}>
                {filteredReports.map((rep, idx) => {
                  const repId = String(rep.reportId || rep.id || `rep-${idx}`);
                  const tierBadge = getTierDisplay(rep.reporterTier as CredibilityTier | undefined);
                  const repDate = String(rep.incidentDate || rep.createdAt || "");
                  const repTarget = String(rep.suspectWalletOrUrl || rep.target || "");
                  const repSummaryText = String(rep.summary || rep.description || "");
                  
                  return (
                    <div key={repId} className="glass" style={{ borderRadius: "18px", padding: "20px", display: "grid", gap: "12px" }}>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                        <span style={{ fontSize: "12px", fontWeight: 800, padding: "4px 12px", borderRadius: "999px", background: rep.verificationStatus === "on_chain_verified" ? "rgba(16,185,129,0.15)" : "rgba(245,158,11,0.15)", color: rep.verificationStatus === "on_chain_verified" ? "#10B981" : "#FBBF24" }}>
                          {rep.verificationStatus === "on_chain_verified" ? (isAr ? "✓ مؤكد بالبلوكشين" : "✓ On-Chain") : (isAr ? "⏳ قيد المراجعة" : "⏳ Pending")}
                        </span>
                        <span style={{ fontSize: "12.5px", color: textSub }}>{repDate}</span>
                      </div>
                      <div style={{ fontFamily: "monospace", fontSize: "14px", wordBreak: "break-all", color: "#F87171", background: "rgba(239,68,68,0.05)", padding: "12px", borderRadius: "12px", fontWeight: 600, border: "1px solid rgba(239,68,68,0.1)" }}>{repTarget}</div>
                      <p style={{ margin: 0, fontSize: "14px", lineHeight: 1.6, color: textMain }}>{repSummaryText}</p>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", paddingTop: "12px", borderTop: `1px solid ${borderCol}`, fontSize: "12.5px", color: textSub }}>
                        <span>{rep.reporterAlias} • <span style={{ color: tierBadge.color, fontWeight: 700 }}>{tierBadge.title}</span></span>
                        {Boolean(rep.isOwnReport) && (<button type="button" onClick={() => handleWithdrawOwnReport(repId)} style={{ background: "transparent", border: "none", color: "#F87171", fontSize: "12.5px", fontWeight: 700, cursor: "pointer" }}>{isAr ? "سحب" : "Withdraw"}</button>)}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {/* TAB 4: TRUST */}
        {activeTab === "trust" && (
          <section style={{ display: "grid", gap: "20px", animation: "fadeIn 0.3s ease-out" }}>
            <div className="glass" style={{ borderRadius: "24px", padding: "24px", display: "grid", gap: "16px" }}>
              <div>
                <h2 style={{ margin: 0, fontSize: "18px", fontWeight: 900 }}>{isAr ? "مركز المصداقية" : "Credibility Center"}</h2>
                <p style={{ margin: "6px 0 0", fontSize: "13.5px", color: textSub }}>{isAr ? "ابحث عن سجل أي رائد أو محفظة." : "Search any pioneer or wallet."}</p>
              </div>
              <form onSubmit={handleTrustSearch} style={{ display: "flex", gap: "10px" }}>
                <input type="text" value={trustQuery} onChange={(e) => setTrustQuery(e.target.value)} placeholder={isAr ? "Pioneer #4594..." : "Pioneer #4594..."} style={{ flex: 1, padding: "14px", borderRadius: "12px", border: `1px solid ${borderCol}`, background: bgInput, color: textMain, fontSize: "14px", outline: "none" }} />
                <button type="submit" disabled={trustLoading} style={{ padding: "14px 24px", borderRadius: "12px", border: "none", background: accentGold, color: "#111827", fontWeight: 800, fontSize: "14px", cursor: "pointer" }}>{isAr ? "بحث" : "Check"}</button>
              </form>
              {trustResult && (
                <div style={{ background: bgInput, borderRadius: "16px", padding: "16px", fontSize: "14px", display: "grid", gap: "10px", border: `1px solid ${borderCol}` }}>
                  {trustResult.kind === "reporter" ? (
                    <><div style={{ fontWeight: 800, fontSize: "16px" }}>{String(trustResult.alias)} — <span style={{ color: trustResult.isFlaggedSpammer ? "#EF4444" : "#10B981" }}>{String(trustResult.credibilityScore)}%</span></div></>
                  ) : trustResult.kind === "target" ? (
                    <><div style={{ fontWeight: 800, color: "#FCA5A5" }}>{isAr ? "هدف مرصود" : "Flagged Target"}</div></>
                  ) : (<div style={{ color: textSub }}>{isAr ? "نظيف." : "Clean."}</div>)}
                </div>
              )}
            </div>
          </section>
        )}

        {/* TAB 5: SETTINGS */}
        {activeTab === "settings" && (
          <section style={{ display: "grid", gap: "20px", animation: "fadeIn 0.3s ease-out" }}>
            <div className="glass" style={{ borderRadius: "24px", padding: "24px", display: "grid", gap: "20px" }}>
              <h2 style={{ margin: 0, fontSize: "18px", fontWeight: 900 }}>{isAr ? "الإعدادات" : "Settings"}</h2>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <span style={{ fontSize: "14.5px", fontWeight: 600 }}>{isAr ? "ميثاق الأمان" : "Safety Charter"}</span>
                <button type="button" onClick={() => setShowConsentModal(true)} style={{ padding: "8px 16px", borderRadius: "10px", border: `1px solid ${borderCol}`, background: bgInput, color: textMain, fontWeight: 700, fontSize: "13px", cursor: "pointer" }}>{isAr ? "عرض" : "View"}</button>
              </div>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <span style={{ fontSize: "14.5px", fontWeight: 600 }}>{isAr ? "المظهر" : "Theme"}</span>
                <button type="button" onClick={() => setDarkMode((prev) => !prev)} style={{ padding: "8px 16px", borderRadius: "10px", border: `1px solid ${borderCol}`, background: bgInput, color: textMain, fontWeight: 700, fontSize: "13px", cursor: "pointer" }}>{darkMode ? "Light" : "Dark"}</button>
              </div>
            </div>
            {myProfile && (
              <div className="glass" style={{ borderRadius: "24px", padding: "24px", display: "grid", gap: "10px" }}>
                <div style={{ fontWeight: 800, fontSize: "16px" }}>{isAr ? "ملفك الأمني" : "Your Profile"}</div>
                <div style={{ fontSize: "13.5px", color: textSub, lineHeight: 1.6 }}>{isAr ? `المعرف: ${myProfile.alias} • المصداقية: ${myProfile.credibilityScore}%` : `Alias: ${myProfile.alias} • Score: ${myProfile.credibilityScore}%`}</div>
              </div>
            )}
          </section>
        )}
      </main>

      {/* Floating Premium Bottom Navigation */}
      <div style={{ position: "fixed", bottom: "20px", left: "16px", right: "16px", zIndex: 40, display: "flex", justifyContent: "center", pointerEvents: "none" }}>
        <nav style={{ background: darkMode ? "rgba(19, 25, 39, 0.85)" : "rgba(255, 255, 255, 0.85)", backdropFilter: "blur(24px)", WebkitBackdropFilter: "blur(24px)", border: `1px solid ${borderCol}`, borderRadius: "24px", padding: "8px", display: "flex", gap: "4px", pointerEvents: "auto", boxShadow: "0 20px 40px -10px rgba(0,0,0,0.5)", maxWidth: "500px", width: "100%" }}>
          {([
            { id: "scan", icon: <Icons.Scan />, ar: "الفحص", en: "Scan" },
            { id: "apps", icon: <Icons.Apps />, ar: "التطبيقات", en: "Apps" },
            { id: "reports", icon: <Icons.Reports />, ar: "البلاغات", en: "Reports" },
            { id: "trust", icon: <Icons.Trust />, ar: "المصداقية", en: "Trust" },
            { id: "settings", icon: <Icons.Settings />, ar: "الإعدادات", en: "Settings" },
          ] as const).map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button key={tab.id} type="button" onClick={() => setActiveTab(tab.id)} style={{ flex: 1, border: "none", background: active ? `linear-gradient(135deg, rgba(245, 158, 11, 0.15), rgba(139, 92, 246, 0.15))` : "transparent", color: active ? accentGold : textSub, borderRadius: "16px", padding: "10px 4px", display: "flex", flexDirection: "column", alignItems: "center", gap: "4px", cursor: "pointer", fontWeight: active ? 800 : 600, fontSize: "10.5px", transition: "all 0.2s ease" }}>
                <div style={{ transform: active ? "scale(1.1)" : "scale(1)", transition: "transform 0.2s ease" }}>
                  {tab.icon}
                </div>
                <span>{isAr ? tab.ar : tab.en}</span>
              </button>
            );
          })}
        </nav>
      </div>
    </div>
  );
}
