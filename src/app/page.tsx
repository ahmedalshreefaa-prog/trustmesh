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
        if (!ctx) {
          reject(new Error("Canvas unavailable"));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const compressed = canvas.toDataURL("image/jpeg", 0.68);
        resolve(compressed);
      };
      img.onerror = () => reject(new Error("Invalid image"));
      img.src = String(reader.result || "");
    };
    reader.onerror = () => reject(new Error("File read failed"));
    reader.readAsDataURL(file);
  });
}

// Professional SVG Icons (Replacing Emojis)
const Icons = {
  Scan: () => <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>,
  Apps: () => <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/></svg>,
  Reports: () => <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/><polyline points="10 9 9 9 8 9"/></svg>,
  Trust: () => <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="M12 8v8"/><path d="M8 12h8"/></svg>,
  Settings: () => <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>,
  ShieldAlert: () => <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>,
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
      if (user?.accessToken) {
        headers.Authorization = `Bearer ${user.accessToken}`;
      }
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

  // Premium Theme Palette
  const bgPage = darkMode ? "#0B0F19" : "#F8FAFC"; // Deep space dark, clean light
  const bgCard = darkMode ? "rgba(19, 25, 39, 0.7)" : "rgba(255, 255, 255, 0.9)";
  const bgCardHover = darkMode ? "rgba(28, 36, 54, 0.9)" : "#FFFFFF";
  const bgInput = darkMode ? "rgba(11, 15, 25, 0.6)" : "#F1F5F9";
  const textMain = darkMode ? "#F8FAFC" : "#0F172A";
  const textSub = darkMode ? "#94A3B8" : "#64748B";
  const borderCol = darkMode ? "rgba(255, 255, 255, 0.08)" : "rgba(0, 0, 0, 0.06)";
  const accentGold = "#F59E0B";
  const accentPurple = "#8B5CF6";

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
  const ringCircumference = 2 * Math.PI * 24;
  const ringOffset = ringCircumference - (Math.max(0, Math.min(100, numericSafetyScore)) / 100) * ringCircumference;

  return (
    <div style={{ minHeight: "100vh", background: bgPage, color: textMain, fontFamily: "system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif", paddingBottom: "90px", transition: "background 0.3s ease" }}>
      
      {/* Background Mesh Gradient for Dark Mode */}
      {darkMode && (
        <div style={{ position: "fixed", top: 0, left: 0, right: 0, bottom: 0, zIndex: -1, background: "radial-gradient(circle at 10% 10%, rgba(139, 92, 246, 0.15) 0%, transparent 40%), radial-gradient(circle at 90% 90%, rgba(245, 158, 11, 0.1) 0%, transparent 40%)" }} />
      )}

      <ConsentDisclaimerGate lang={lang} darkMode={darkMode} forceOpen={showConsentModal} onCloseForce={() => setShowConsentModal(false)} />

      {/* Premium Header */}
      <header style={{ position: "sticky", top: 0, zIndex: 30, background: darkMode ? "rgba(11, 15, 25, 0.85)" : "rgba(255, 255, 255, 0.85)", backdropFilter: "blur(20px)", WebkitBackdropFilter: "blur(20px)", borderBottom: `1px solid ${borderCol}`, padding: "12px 16px" }}>
        <div style={{ maxWidth: "720px", margin: "0 auto", display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
            <div style={{ width: "42px", height: "42px", borderRadius: "14px", background: `linear-gradient(135deg, ${accentGold} 0%, ${accentPurple} 100%)`, display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 900, color: "#fff", fontSize: "16px", boxShadow: "0 8px 24px -6px rgba(139, 92, 246, 0.5)" }}>
              TM
            </div>
            <div>
              <div style={{ fontWeight: 900, fontSize: "18px", letterSpacing: "-0.02em", display: "flex", alignItems: "center", gap: "6px" }}>
                TrustMesh
                <span style={{ fontSize: "10px", padding: "2px 6px", borderRadius: "6px", background: "rgba(139, 92, 246, 0.15)", color: accentPurple, border: `1px solid rgba(139, 92, 246, 0.3)` }}>PRO</span>
              </div>
              <div style={{ fontSize: "12px", color: textSub, fontWeight: 500 }}>
                {isAr ? "درع أمان لمنظومة Pi" : isEs ? "Escudo Web3" : isVi ? "Lá chắn Bảo mật" : "Pi Ecosystem Shield"}
              </div>
            </div>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
            <select aria-label="Language" value={lang} onChange={(e) => setLang(e.target.value as LanguageCode)} style={{ padding: "6px 10px", borderRadius: "10px", border: `1px solid ${borderCol}`, background: bgInput, color: textMain, fontSize: "12px", fontWeight: 700, cursor: "pointer", outline: "none" }}>
              <option value="ar">AR 🇪🇬</option>
              <option value="en">EN 🌐</option>
              <option value="es">ES 🇪🇸</option>
              <option value="vi">VI 🇻🇳</option>
            </select>
            <button type="button" onClick={() => setDarkMode((prev) => !prev)} aria-label="Toggle Theme" style={{ width: "34px", height: "34px", borderRadius: "10px", border: `1px solid ${borderCol}`, background: bgInput, color: textMain, fontSize: "14px", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center" }}>
              {darkMode ? "☀️" : "🌙"}
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main style={{ maxWidth: "720px", margin: "0 auto", padding: "16px", display: "grid", gap: "16px" }}>
        
        <PiAuthGate user={user} onUserChange={setUser} onSdkEnvironmentChange={(inPi) => setIsExternalBrowser(!inPi)} myProfile={myProfile} lang={lang} theme={darkMode ? "dark" : "light"} />

        {/* KPI Cards */}
        <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: "10px" }}>
          {[
            { label: isAr ? "عملية فحص" : "Scans", value: stats.totalScans, color: accentGold },
            { label: isAr ? "هدف مرصود" : "Flagged", value: registrySummary.length, color: "#EF4444" },
            { label: isAr ? "حارس نشط" : "Guardians", value: stats.activeGuardians, color: "#10B981" },
          ].map((kpi, i) => (
            <div key={i} style={{ background: bgCard, backdropFilter: "blur(12px)", border: `1px solid ${borderCol}`, borderRadius: "16px", padding: "14px 10px", textAlign: "center", boxShadow: "0 4px 20px -10px rgba(0,0,0,0.2)" }}>
              <div style={{ fontWeight: 900, fontSize: "20px", color: kpi.color }}>{kpi.value}</div>
              <div style={{ fontSize: "11.5px", color: textSub, marginTop: "4px", fontWeight: 600 }}>{kpi.label}</div>
            </div>
          ))}
        </div>

        {/* TAB 1: SCAN */}
        {activeTab === "scan" && (
          <section style={{ background: bgCard, backdropFilter: "blur(16px)", border: `1px solid ${borderCol}`, borderRadius: "24px", padding: "20px", display: "grid", gap: "16px", boxShadow: "0 20px 40px -20px rgba(0,0,0,0.3)" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "10px" }}>
              <div>
                <div style={{ display: "inline-flex", alignItems: "center", gap: "6px", fontSize: "11px", fontWeight: 800, padding: "4px 10px", borderRadius: "999px", background: "rgba(16, 185, 129, 0.15)", color: "#34D399", marginBottom: "8px" }}>
                  <span>●</span> {isAr ? "متصل بشبكة Pi Horizon" : "Live Pi Horizon"}
                </div>
                <h1 style={{ margin: 0, fontSize: "20px", fontWeight: 900, letterSpacing: "-0.02em" }}>
                  {isAr ? "افحص المحفظة أو الرابط" : "Verify Wallet or Link"}
                </h1>
                <p style={{ margin: "6px 0 0", fontSize: "13px", color: textSub, lineHeight: 1.5 }}>
                  {isAr ? "تحليل لحظي للمعاملات، كشف التصيد في الـ Memo، ومطابقة سجل البلاغات." : "Real-time on-chain inspection and verified threat matching."}
                </p>
              </div>
              <button type="button" onClick={() => setShowScoreGuide((prev) => !prev)} style={{ padding: "6px 12px", borderRadius: "10px", border: `1px solid ${borderCol}`, background: bgInput, color: textSub, fontSize: "12px", fontWeight: 700, cursor: "pointer", transition: "all 0.2s" }}>
                {isAr ? "دليل التقييم ⓘ" : "Scoring ⓘ"}
              </button>
            </div>

            <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
              <span style={{ fontSize: "12px", color: textSub, fontWeight: 700 }}>{isAr ? "أمثلة سريعة:" : "Quick Test:"}</span>
              <button type="button" onClick={() => handleQuickDemoScan("https://pinet.com", "")} style={{ padding: "6px 12px", borderRadius: "999px", border: "1px solid rgba(16, 185, 129, 0.3)", background: "rgba(16, 185, 129, 0.1)", color: "#34D399", fontSize: "11.5px", fontWeight: 700, cursor: "pointer" }}>{isAr ? "✅ نطاق موثوق" : "✅ Trusted"}</button>
              <button type="button" onClick={() => handleQuickDemoScan("https://pi-network-airdrop-claim.xyz", "Claim your 314 Pi bonus reward now!")} style={{ padding: "6px 12px", borderRadius: "999px", border: "1px solid rgba(239, 68, 68, 0.3)", background: "rgba(239, 68, 68, 0.1)", color: "#FCA5A5", fontSize: "11.5px", fontWeight: 700, cursor: "pointer" }}>{isAr ? "⛔ تصيّد" : "⛔ Phishing"}</button>
              <button type="button" onClick={() => handleQuickDemoScan("", "Verify wallet at http://minepi-unlock.top to unlock balance")} style={{ padding: "6px 12px", borderRadius: "999px", border: "1px solid rgba(245, 158, 11, 0.3)", background: "rgba(245, 158, 11, 0.1)", color: "#FBBF24", fontSize: "11.5px", fontWeight: 700, cursor: "pointer" }}>{isAr ? "⚠️ Memo مشبوه" : "⚠️ Suspicious Memo"}</button>
            </div>

            {showScoreGuide && (
              <div style={{ background: bgInput, borderRadius: "16px", padding: "14px", fontSize: "12.5px", lineHeight: 1.6, color: textSub, border: `1px solid ${borderCol}` }}>
                <div style={{ fontWeight: 800, color: textMain, marginBottom: "6px" }}>{isAr ? "دليل قراءة مؤشر الأمان (0% إلى 100%):" : "Safety Score Guide:"}</div>
                <div style={{ marginBottom: "4px" }}>• <strong style={{ color: "#10B981" }}>85% – 100%:</strong> {isAr ? "سجل نظيف بدون بلاغات مؤكدة." : "Clean history."}</div>
                <div style={{ marginBottom: "4px" }}>• <strong style={{ color: "#F59E0B" }}>50% – 84%:</strong> {isAr ? "يتطلب الحذر (بلاغ قيد المراجعة)." : "Exercise caution."}</div>
                <div>• <strong style={{ color: "#EF4444" }}>0% – 49%:</strong> {isAr ? "خطر مرتفع (أدلة معاملات أو روابط احتيالية)." : "High risk."}</div>
              </div>
            )}

            <form onSubmit={handleRunScan} style={{ display: "grid", gap: "14px" }}>
              <div>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "8px" }}>
                  <label style={{ fontSize: "13px", fontWeight: 700 }}>{isAr ? "عنوان المحفظة أو رابط الموقع" : "Wallet Address or URL"}</label>
                  <button type="button" onClick={handlePasteTarget} style={{ background: "rgba(139, 92, 246, 0.15)", border: "none", borderRadius: "8px", padding: "4px 10px", color: accentPurple, fontSize: "12px", fontWeight: 800, cursor: "pointer" }}>{isAr ? "لصق 📋" : "Paste 📋"}</button>
                </div>
                <input type="text" value={scanTarget} onChange={(e) => setScanTarget(e.target.value)} placeholder={isAr ? "الصق العنوان هنا..." : "Paste address here..."} style={{ width: "100%", boxSizing: "border-box", padding: "14px 16px", borderRadius: "14px", border: `1px solid ${borderCol}`, background: bgInput, color: textMain, fontSize: "14px", outline: "none", transition: "border 0.2s" }} />
              </div>

              <div>
                <label style={{ display: "block", fontSize: "13px", fontWeight: 700, marginBottom: "8px" }}>{isAr ? "رسالة المعاملة (Memo) — اختياري" : "Transaction Memo — Optional"}</label>
                <input type="text" value={scanMemo} onChange={(e) => setScanMemo(e.target.value)} placeholder={isAr ? "الصق نص الـ Memo لفحصه..." : "Paste Memo text to check..."} style={{ width: "100%", boxSizing: "border-box", padding: "14px 16px", borderRadius: "14px", border: `1px solid ${borderCol}`, background: bgInput, color: textMain, fontSize: "14px", outline: "none", transition: "border 0.2s" }} />
              </div>

              <button type="submit" disabled={scanLoading} style={{ padding: "16px", borderRadius: "16px", border: "none", background: `linear-gradient(135deg, ${accentGold} 0%, #EA580C 100%)`, color: "#fff", fontWeight: 900, fontSize: "15px", cursor: scanLoading ? "wait" : "pointer", opacity: scanLoading ? 0.8 : 1, boxShadow: "0 12px 28px -8px rgba(245, 158, 11, 0.6)", transition: "transform 0.1s", transform: scanLoading ? "scale(0.98)" : "scale(1)" }}>
                {scanLoading ? (isAr ? "جاري الفحص العميق..." : "Running Deep Scan...") : (isAr ? "🛡️ بدء الفحص الشامل" : "🛡️ Run Comprehensive Scan")}
              </button>
            </form>

            {scanError && (<div style={{ padding: "14px", borderRadius: "14px", background: "rgba(239, 68, 68, 0.1)", border: "1px solid rgba(239, 68, 68, 0.3)", color: "#FCA5A5", fontSize: "13px", fontWeight: 500 }}>{scanError}</div>)}

            {scanResult && (
              <div style={{ background: bgCardHover, borderRadius: "20px", padding: "18px", border: `1px solid ${scanResult.riskLevel === "malicious" ? "rgba(239,68,68,0.4)" : scanResult.riskLevel === "suspicious" ? "rgba(245,158,11,0.4)" : "rgba(16,185,129,0.4)"}`, display: "grid", gap: "16px", boxShadow: "0 10px 30px -10px rgba(0,0,0,0.2)" }}>
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "12px" }}>
                  <div>
                    <div style={{ fontWeight: 900, fontSize: "16px", color: scanResult.riskLevel === "malicious" ? "#EF4444" : scanResult.riskLevel === "suspicious" ? "#F59E0B" : "#10B981" }}>
                      {scanResult.riskLevel === "malicious" ? (isAr ? "⛔ خطر مرتفع — تجنب التحويل" : "⛔ High Risk") : scanResult.riskLevel === "suspicious" ? (isAr ? "⚠️ يتطلب الحذر" : "⚠️ Caution Advised") : (isAr ? "✅ سجل نظيف وآمن" : "✅ Clean & Safe")}
                    </div>
                    <div style={{ fontSize: "12px", color: textSub, marginTop: "4px", wordBreak: "break-all" }}>{scanResult.target}</div>
                  </div>
                  <div style={{ position: "relative", width: "64px", height: "64px", flexShrink: 0, display: "flex", alignItems: "center", justifyContent: "center" }}>
                    <svg width="64" height="64" style={{ transform: "rotate(-90deg)" }}>
                      <circle cx="32" cy="32" r="26" stroke={darkMode ? "#1E293B" : "#E2E8F0"} strokeWidth="6" fill="transparent" />
                      <circle cx="32" cy="32" r="26" stroke={scanResult.riskLevel === "malicious" ? "#EF4444" : scanResult.riskLevel === "suspicious" ? "#F59E0B" : "#10B981"} strokeWidth="6" strokeDasharray={2 * Math.PI * 26} strokeDashoffset={2 * Math.PI * 26 - (numericSafetyScore / 100) * 2 * Math.PI * 26} strokeLinecap="round" fill="transparent" style={{ transition: "stroke-dashoffset 1s ease-out" }} />
                    </svg>
                    <span style={{ position: "absolute", fontWeight: 900, fontSize: "14px" }}>{numericSafetyScore}%</span>
                  </div>
                </div>
                <ul style={{ margin: 0, paddingInlineStart: "18px", display: "grid", gap: "8px", fontSize: "13px", lineHeight: 1.6, color: textMain }}>
                  {(scanResult.reasons || []).map((r, i) => (<li key={i}>{r}</li>))}
                </ul>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", paddingTop: "12px", borderTop: `1px solid ${borderCol}`, gap: "8px" }}>
                  <span style={{ fontSize: "12px", color: textSub, fontWeight: 500 }}>{chainTxCount !== null ? (isAr ? `تم فحص ${chainTxCount} معاملة` : `Scanned ${chainTxCount} tx`) : (isAr ? "تحليل فوري" : "Instant check")}</span>
                  <button type="button" onClick={handleShareAlert} style={{ padding: "8px 14px", borderRadius: "10px", border: `1px solid rgba(245, 158, 11, 0.4)`, background: "rgba(245, 158, 11, 0.1)", color: accentGold, fontSize: "12px", fontWeight: 800, cursor: "pointer" }}>{shareCopied ? (isAr ? "✓ تم النسخ" : "✓ Copied") : (isAr ? "مشاركة النتيجة ↗" : "Share Result ↗")}</button>
                </div>
              </div>
            )}
          </section>
        )}

        {/* TAB 2: APPS */}
        {activeTab === "apps" && (<AppReputationHub user={user} lang={lang} darkMode={darkMode} />)}

        {/* TAB 3: REPORTS */}
        {activeTab === "reports" && (
          <section style={{ display: "grid", gap: "16px" }}>
            <div style={{ background: bgCard, border: `1px solid ${borderCol}`, borderRadius: "20px", padding: "18px", display: "flex", justifyContent: "space-between", alignItems: "center", gap: "10px" }}>
              <div>
                <h2 style={{ margin: 0, fontSize: "16px", fontWeight: 900 }}>{isAr ? "سجل البلاغات المجتمعية" : "Community Threat Registry"}</h2>
                <div style={{ fontSize: "12px", color: textSub, marginTop: "4px" }}>{isAr ? "تُخفى هويات المبلغين وتُوثق الأدلة." : "Identities anonymized; evidence verified."}</div>
              </div>
              <button type="button" onClick={() => setShowNewReportForm((prev) => !prev)} style={{ padding: "10px 16px", borderRadius: "12px", border: "none", background: `linear-gradient(135deg, ${accentGold}, #D97706)`, color: "#111827", fontWeight: 800, fontSize: "13px", cursor: "pointer", whiteSpace: "nowrap" }}>{showNewReportForm ? (isAr ? "إغلاق" : "Close") : (isAr ? "+ بلاغ جديد" : "+ New Report")}</button>
            </div>

            {showNewReportForm && (
              <form onSubmit={handleSubmitReport} style={{ background: bgCard, border: `1px solid ${borderCol}`, borderRadius: "20px", padding: "18px", display: "grid", gap: "12px" }}>
                <div style={{ fontWeight: 800, fontSize: "15px" }}>{isAr ? "تقديم بلاغ أمني" : "Submit Security Report"}</div>
                {isExternalBrowser && !user && (<div style={{ padding: "12px", borderRadius: "12px", background: "rgba(245, 158, 11, 0.15)", color: "#FBBF24", fontSize: "12px", fontWeight: 600 }}>{isAr ? "ملاحظة: يتطلب فتح التطبيق في Pi Browser." : "Note: Requires official Pi Browser."}</div>)}
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "8px" }}>
                  <button type="button" onClick={() => setReportTargetType("wallet")} style={{ padding: "10px", borderRadius: "12px", border: `1px solid ${borderCol}`, background: reportTargetType === "wallet" ? "rgba(245,158,11,0.15)" : bgInput, color: textMain, fontWeight: 700, fontSize: "13px", cursor: "pointer" }}>{isAr ? "محفظة Pi" : "Pi Wallet"}</button>
                  <button type="button" onClick={() => setReportTargetType("url")} style={{ padding: "10px", borderRadius: "12px", border: `1px solid ${borderCol}`, background: reportTargetType === "url" ? "rgba(245,158,11,0.15)" : bgInput, color: textMain, fontWeight: 700, fontSize: "13px", cursor: "pointer" }}>{isAr ? "رابط تصيّد" : "Phishing URL"}</button>
                </div>
                <input type="text" value={reportSuspect} onChange={(e) => setReportSuspect(e.target.value)} placeholder={reportTargetType === "wallet" ? (isAr ? "عنوان المحفظة G..." : "Wallet G...") : (isAr ? "الرابط https://..." : "URL https://...")} style={{ width: "100%", boxSizing: "border-box", padding: "12px 14px", borderRadius: "12px", border: `1px solid ${borderCol}`, background: bgInput, color: textMain, fontSize: "13.5px", outline: "none" }} />
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "8px" }}>
                  <input type="date" value={reportDate} onChange={(e) => setReportDate(e.target.value)} style={{ width: "100%", boxSizing: "border-box", padding: "12px 14px", borderRadius: "12px", border: `1px solid ${borderCol}`, background: bgInput, color: textMain, fontSize: "13px" }} />
                  <input type="text" value={reportTxHash} onChange={(e) => setReportTxHash(e.target.value)} placeholder={isAr ? "Tx Hash (اختياري)" : "Tx Hash (Optional)"} style={{ width: "100%", boxSizing: "border-box", padding: "12px 14px", borderRadius: "12px", border: `1px solid ${borderCol}`, background: bgInput, color: textMain, fontSize: "13px" }} />
                </div>
                <textarea rows={3} value={reportSummary} onChange={(e) => setReportSummary(e.target.value)} placeholder={isAr ? "اشرح تفاصيل الواقعة..." : "Describe the incident..."} style={{ width: "100%", boxSizing: "border-box", padding: "12px 14px", borderRadius: "12px", border: `1px solid ${borderCol}`, background: bgInput, color: textMain, fontSize: "13.5px", resize: "vertical", outline: "none" }} />
                <div style={{ background: bgInput, padding: "12px", borderRadius: "12px", border: `1px dashed ${borderCol}`, display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px" }}>
                  <label style={{ fontSize: "13px", fontWeight: 700, cursor: "pointer", color: accentGold }}>{isAr ? "📎 إرفاق لقطة شاشة" : "📎 Attach Screenshot"}<input type="file" accept="image/*" onChange={handleEvidenceFileChange} style={{ display: "none" }} /></label>
                  {reportImage && (<div style={{ display: "flex", alignItems: "center", gap: "8px" }}><span style={{ fontSize: "12px", color: "#10B981", fontWeight: 700 }}>{isAr ? "✓ مرفقة" : "✓ Attached"}</span><button type="button" onClick={() => setReportImage(null)} style={{ background: "transparent", border: "none", color: "#EF4444", fontSize: "12px", cursor: "pointer" }}>✕</button></div>)}
                </div>
                {reportFeedback && (<div style={{ padding: "12px", borderRadius: "12px", fontSize: "13px", background: reportFeedback.type === "success" ? "rgba(16,185,129,0.15)" : "rgba(239,68,68,0.15)", color: reportFeedback.type === "success" ? "#34D399" : "#FCA5A5", fontWeight: 600 }}>{reportFeedback.text}</div>)}
                <button type="submit" disabled={reportSubmitting} style={{ padding: "14px", borderRadius: "14px", border: "none", background: `linear-gradient(135deg, ${accentGold}, #D97706)`, color: "#111827", fontWeight: 800, fontSize: "14px", cursor: reportSubmitting ? "wait" : "pointer" }}>{reportSubmitting ? (isAr ? "جاري الحفظ..." : "Saving...") : (isAr ? "إرسال البلاغ" : "Submit Report")}</button>
              </form>
            )}

            <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
              {([{ id: "all", ar: "الكل", en: "All" }, { id: "verified", ar: "مؤكدة", en: "Verified" }, { id: "pending", ar: "قيد المراجعة", en: "Pending" }] as const).map((f) => (
                <button key={f.id} type="button" onClick={() => setReportFilter(f.id)} style={{ padding: "8px 16px", borderRadius: "999px", border: `1px solid ${borderCol}`, background: reportFilter === f.id ? accentGold : bgCard, color: reportFilter === f.id ? "#111827" : textSub, fontWeight: 700, fontSize: "12px", cursor: "pointer", transition: "all 0.2s" }}>{isAr ? f.ar : f.en}</button>
              ))}
            </div>

            {reportsLoading ? (
              <div style={{ textAlign: "center", padding: "30px", color: textSub, fontSize: "14px" }}>{isAr ? "جاري تحميل السجل..." : "Loading..."}</div>
            ) : filteredReports.length === 0 ? (
              <div style={{ background: bgCard, border: `1px solid ${borderCol}`, borderRadius: "20px", padding: "30px", textAlign: "center", color: textSub, fontSize: "14px" }}>{isAr ? "لا توجد بلاغات مطابقة حالياً." : "No reports found."}</div>
            ) : (
              <div style={{ display: "grid", gap: "12px" }}>
                {filteredReports.map((rep, idx) => {
                  const repId = String(rep.reportId || rep.id || `rep-${idx}`);
                  const tierBadge = getTierDisplay(rep.reporterTier as CredibilityTier | undefined);
                  const repDate = String(rep.incidentDate || rep.createdAt || "");
                  const repTarget = String(rep.suspectWalletOrUrl || rep.target || "");
                  const repSummaryText = String(rep.summary || rep.description || "");
                  const repEvidenceImg = typeof rep.evidenceImage === "string" ? rep.evidenceImage : typeof rep.evidence === "string" && rep.evidence.startsWith("data:image") ? rep.evidence : null;
                  const repScore = typeof rep.reporterCredibilityScore === "number" ? rep.reporterCredibilityScore : null;

                  return (
                    <div key={repId} style={{ background: bgCard, border: `1px solid ${borderCol}`, borderRadius: "18px", padding: "16px", display: "grid", gap: "10px", boxShadow: "0 4px 15px -10px rgba(0,0,0,0.1)" }}>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                        <span style={{ fontSize: "11.5px", fontWeight: 800, padding: "4px 10px", borderRadius: "999px", background: rep.verificationStatus === "on_chain_verified" ? "rgba(16,185,129,0.15)" : rep.verificationStatus === "community_verified" ? "rgba(245,158,11,0.15)" : "rgba(148,163,184,0.15)", color: rep.verificationStatus === "on_chain_verified" ? "#10B981" : rep.verificationStatus === "community_verified" ? "#FBBF24" : textSub }}>
                          {rep.verificationStatus === "on_chain_verified" ? (isAr ? "✓ مؤكد بالبلوكشين" : "✓ On-Chain Verified") : rep.verificationStatus === "community_verified" ? (isAr ? "✓ مؤكد مجتمعياً" : "✓ Community Verified") : (isAr ? "⏳ قيد المراجعة" : "⏳ Pending")}
                        </span>
                        <span style={{ fontSize: "12px", color: textSub, fontWeight: 500 }}>{repId} • {repDate}</span>
                      </div>
                      <div style={{ fontFamily: "monospace", fontSize: "13px", wordBreak: "break-all", color: "#F87171", background: bgInput, padding: "10px 12px", borderRadius: "10px", fontWeight: 600 }}>{repTarget}</div>
                      <p style={{ margin: 0, fontSize: "13.5px", lineHeight: 1.6, color: textMain }}>{repSummaryText}</p>
                      {repEvidenceImg && (<div><button type="button" onClick={() => setPreviewImageModal(repEvidenceImg)} style={{ padding: "6px 12px", borderRadius: "8px", border: `1px solid ${borderCol}`, background: bgInput, color: "#38BDF8", fontSize: "12px", fontWeight: 700, cursor: "pointer" }}>{isAr ? "🖼️ عرض الإثبات" : "🖼️ View Evidence"}</button></div>)}
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", paddingTop: "10px", borderTop: `1px solid ${borderCol}`, fontSize: "12px", color: textSub }}>
                        <span>{rep.reporterAlias} • <span style={{ color: tierBadge.color, fontWeight: 700 }}>{tierBadge.title}{repScore !== null ? ` (${repScore}%)` : ""}</span></span>
                        {Boolean(rep.isOwnReport) && (<button type="button" onClick={() => handleWithdrawOwnReport(repId)} style={{ background: "transparent", border: "none", color: "#F87171", fontSize: "12px", fontWeight: 700, cursor: "pointer" }}>{isAr ? "سحب البلاغ" : "Withdraw"}</button>)}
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
          <section style={{ display: "grid", gap: "16px" }}>
            <div style={{ background: bgCard, border: `1px solid ${borderCol}`, borderRadius: "20px", padding: "20px", display: "grid", gap: "14px" }}>
              <div>
                <h2 style={{ margin: 0, fontSize: "16px", fontWeight: 900 }}>{isAr ? "مركز المصداقية" : "Credibility Center"}</h2>
                <p style={{ margin: "4px 0 0", fontSize: "12.5px", color: textSub }}>{isAr ? "ابحث برمز المبلغ أو عنوان المحفظة للتحقق من السجل." : "Search by alias or wallet address."}</p>
              </div>
              <form onSubmit={handleTrustSearch} style={{ display: "flex", gap: "8px" }}>
                <input type="text" value={trustQuery} onChange={(e) => setTrustQuery(e.target.value)} placeholder={isAr ? "مثال: Pioneer #4594 أو G..." : "e.g. Pioneer #4594 or G..."} style={{ flex: 1, padding: "12px 14px", borderRadius: "12px", border: `1px solid ${borderCol}`, background: bgInput, color: textMain, fontSize: "13.5px", outline: "none" }} />
                <button type="submit" disabled={trustLoading} style={{ padding: "12px 20px", borderRadius: "12px", border: "none", background: accentGold, color: "#111827", fontWeight: 800, fontSize: "13px", cursor: "pointer" }}>{isAr ? "بحث" : "Check"}</button>
              </form>
              {trustResult && (
                <div style={{ background: bgInput, borderRadius: "14px", padding: "14px", fontSize: "13px", display: "grid", gap: "8px", border: `1px solid ${borderCol}` }}>
                  {trustResult.kind === "reporter" ? (
                    <><div style={{ fontWeight: 800, fontSize: "15px" }}>{String(trustResult.alias)} — {isAr ? "نسبة المصداقية:" : "Credibility:"} <span style={{ color: trustResult.isFlaggedSpammer ? "#EF4444" : "#10B981" }}>{String(trustResult.credibilityScore)}%</span></div>
                    {Boolean(trustResult.isFlaggedSpammer) && (<div style={{ color: "#EF4444", fontWeight: 700 }}>{isAr ? "⚠️ حساب منخفض المصداقية وبلاغاته مجمدة." : "⚠️ Low credibility, reports frozen."}</div>)}
                    <div style={{ color: textSub }}>{isAr ? `إجمالي البلاغات: ${trustResult.totalReports} • مؤكدة: ${trustResult.verifiedReports} • مرفوضة: ${trustResult.rejectedOrDisputedReports}` : `Total: ${trustResult.totalReports} • Verified: ${trustResult.verifiedReports} • Rejected: ${trustResult.rejectedOrDisputedReports}`}</div></>
                  ) : trustResult.kind === "target" ? (
                    <><div style={{ fontWeight: 800, color: "#FCA5A5" }}>{isAr ? "هدف مسجل في قائمة الرصد" : "Registered Flagged Target"}</div><div style={{ color: textSub }}>{isAr ? `عدد المبلغين: ${trustResult.reportersCount} • مؤشر الأمان: ${trustResult.safetyScore}%` : `Reporters: ${trustResult.reportersCount} • Safety Score: ${trustResult.safetyScore}%`}</div></>
                  ) : (<div style={{ color: textSub }}>{isAr ? "لا توجد سجلات سلبية لهذا الإدخال." : "No negative records found."}</div>)}
                </div>
              )}
            </div>

            <form onSubmit={handleSubmitDispute} style={{ background: bgCard, border: `1px solid ${borderCol}`, borderRadius: "20px", padding: "20px", display: "grid", gap: "12px" }}>
              <div style={{ fontWeight: 800, fontSize: "15px" }}>{isAr ? "تقديم اعتراض" : "Submit Dispute"}</div>
              <div style={{ fontSize: "12.5px", color: textSub }}>{isAr ? "إذا أُبلغ عن محفظتك بالخطأ، قدم طلب مراجعة." : "If your wallet was flagged in error, submit an appeal."}</div>
              <input type="text" value={disputeTarget} onChange={(e) => setDisputeTarget(e.target.value)} placeholder={isAr ? "عنوان المحفظة..." : "Wallet address..."} style={{ width: "100%", boxSizing: "border-box", padding: "12px 14px", borderRadius: "12px", border: `1px solid ${borderCol}`, background: bgInput, color: textMain, fontSize: "13.5px", outline: "none" }} />
              <textarea rows={2} value={disputeReason} onChange={(e) => setDisputeReason(e.target.value)} placeholder={isAr ? "وضح سبب الاعتراض..." : "Explain why..."} style={{ width: "100%", boxSizing: "border-box", padding: "12px 14px", borderRadius: "12px", border: `1px solid ${borderCol}`, background: bgInput, color: textMain, fontSize: "13.5px", outline: "none", resize: "vertical" }} />
              {disputeStatus && (<div style={{ fontSize: "13px", color: "#10B981", fontWeight: 600 }}>{disputeStatus}</div>)}
              <button type="submit" style={{ padding: "12px", borderRadius: "12px", border: `1px solid ${borderCol}`, background: bgInput, color: textMain, fontWeight: 700, fontSize: "13.5px", cursor: "pointer" }}>{isAr ? "إرسال الطلب" : "Submit Appeal"}</button>
            </form>
          </section>
        )}

        {/* TAB 5: SETTINGS */}
        {activeTab === "settings" && (
          <section style={{ display: "grid", gap: "16px" }}>
            <div style={{ background: bgCard, border: `1px solid ${borderCol}`, borderRadius: "20px", padding: "20px", display: "grid", gap: "16px" }}>
              <h2 style={{ margin: 0, fontSize: "16px", fontWeight: 900 }}>{isAr ? "الإعدادات" : "Settings"}</h2>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <span style={{ fontSize: "13.5px", fontWeight: 600 }}>{isAr ? "ميثاق الأمان" : "Safety Charter"}</span>
                <button type="button" onClick={() => setShowConsentModal(true)} style={{ padding: "8px 16px", borderRadius: "10px", border: `1px solid rgba(245, 158, 11, 0.4)`, background: "rgba(245, 158, 11, 0.1)", color: "#FBBF24", fontWeight: 800, fontSize: "12px", cursor: "pointer" }}>{isAr ? "مراجعة" : "View"}</button>
              </div>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <span style={{ fontSize: "13.5px", fontWeight: 600 }}>{isAr ? "المظهر" : "Theme"}</span>
                <button type="button" onClick={() => setDarkMode((prev) => !prev)} style={{ padding: "8px 16px", borderRadius: "10px", border: `1px solid ${borderCol}`, background: bgInput, color: textMain, fontWeight: 700, fontSize: "12px", cursor: "pointer" }}>{darkMode ? (isAr ? "☀️ نهاري" : "☀️ Light") : (isAr ? "🌙 ليلي" : "🌙 Dark")}</button>
              </div>
            </div>

            {myProfile && (
              <div style={{ background: bgCard, border: `1px solid ${borderCol}`, borderRadius: "20px", padding: "20px", display: "grid", gap: "8px" }}>
                <div style={{ fontWeight: 800, fontSize: "15px" }}>{isAr ? "ملفك الأمني" : "Your Security Profile"}</div>
                <div style={{ fontSize: "13px", color: textSub, lineHeight: 1.6 }}>{isAr ? `المعرف: ${myProfile.alias} • المصداقية: ${myProfile.credibilityScore}% • البلاغات اليوم: ${myProfile.reportsToday ?? 0}/${myProfile.dailyLimit ?? 3}` : `Alias: ${myProfile.alias} • Score: ${myProfile.credibilityScore}% • Daily: ${myProfile.reportsToday ?? 0}/${myProfile.dailyLimit ?? 3}`}</div>
              </div>
            )}

            <div style={{ background: bgCard, border: `1px solid ${borderCol}`, borderRadius: "20px", padding: "20px", display: "grid", gap: "12px" }}>
              <div style={{ fontWeight: 800, fontSize: "15px" }}>{isAr ? "الخصوصية والشروط" : "Privacy & Terms"}</div>
              <div style={{ border: `1px solid ${borderCol}`, borderRadius: "14px", overflow: "hidden" }}>
                <button type="button" onClick={() => setOpenLegalDoc(openLegalDoc === "privacy" ? null : "privacy")} style={{ width: "100%", padding: "14px", background: bgInput, border: "none", color: textMain, fontWeight: 700, fontSize: "13px", textAlign: isAr ? "right" : "left", cursor: "pointer" }}>{isAr ? "🔒 سياسة الخصوصية" : "🔒 Privacy Policy"}</button>
                {openLegalDoc === "privacy" && (<div style={{ padding: "14px", fontSize: "12.5px", lineHeight: 1.6, color: textSub }}>{isAr ? "1. عدم جمع المفاتيح السرية: لا يطلب TrustMesh ولا يخزن مطلقاً عبارة المرور.\n2. تعمية الهوية: يتم تحويل معرّف Pi إلى تجزئة مشفرة.\n3. التحكم بالبيانات: يمكنك سحب بلاغاتك في أي وقت." : "1. Zero Secret Collection: TrustMesh never asks for or stores your passphrase.\n2. Anonymization: Pi IDs are cryptographically hashed.\n3. Data Control: You can withdraw reports anytime."}</div>)}
              </div>
              <div style={{ border: `1px solid ${borderCol}`, borderRadius: "14px", overflow: "hidden" }}>
                <button type="button" onClick={() => setOpenLegalDoc(openLegalDoc === "terms" ? null : "terms")} style={{ width: "100%", padding: "14px", background: bgInput, border: "none", color: textMain, fontWeight: 700, fontSize: "13px", textAlign: isAr ? "right" : "left", cursor: "pointer" }}>{isAr ? "⚖️ شروط الاستخدام" : "⚖️ Terms of Use"}</button>
                {openLegalDoc === "terms" && (<div style={{ padding: "14px", fontSize: "12.5px", lineHeight: 1.6, color: textSub }}>{isAr ? "يوفر TrustMesh مؤشرات تحليلية استرشادية تعتمد على بيانات البلوكشين العامة وبلاغات المجتمع الموثقة. يُحظر استخدام المنصة لنشر بيانات شخصية أو بلاغات كيدية." : "TrustMesh provides advisory risk intelligence from public blockchain records and verified community reports. Doxxing and malicious false reporting are strictly prohibited."}</div>)}
              </div>
            </div>
          </section>
        )}
      </main>

      {/* Image Modal */}
      {previewImageModal && (
        <div onClick={() => setPreviewImageModal(null)} style={{ position: "fixed", inset: 0, zIndex: 50, background: "rgba(0,0,0,0.85)", backdropFilter: "blur(4px)", display: "flex", alignItems: "center", justifyContent: "center", padding: "20px" }}>
          <img src={previewImageModal} alt="Evidence" style={{ maxWidth: "100%", maxHeight: "85vh", borderRadius: "16px", border: "1px solid rgba(255,255,255,0.2)", boxShadow: "0 20px 50px rgba(0,0,0,0.5)" }} />
        </div>
      )}

      {/* Premium Bottom Navigation */}
      <nav style={{ position: "fixed", bottom: 0, left: 0, right: 0, zIndex: 40, background: darkMode ? "rgba(11, 15, 25, 0.9)" : "rgba(255, 255, 255, 0.9)", backdropFilter: "blur(20px)", WebkitBackdropFilter: "blur(20px)", borderTop: `1px solid ${borderCol}`, padding: "10px 8px", paddingBottom: "max(10px, env(safe-area-inset-bottom))" }}>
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
              <button key={tab.id} type="button" onClick={() => setActiveTab(tab.id)} style={{ border: "none", background: active ? "linear-gradient(135deg, rgba(245, 158, 11, 0.15), rgba(139, 92, 246, 0.15))" : "transparent", color: active ? accentGold : textSub, borderRadius: "14px", padding: "8px 4px", display: "flex", flexDirection: "column", alignItems: "center", gap: "4px", cursor: "pointer", fontWeight: active ? 800 : 600, fontSize: "11px", transition: "all 0.2s ease" }}>
                <div style={{ transform: active ? "scale(1.1)" : "scale(1)", transition: "transform 0.2s ease" }}>
                  {tab.icon}
                </div>
                <span>{isAr ? tab.ar : tab.en}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
