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

export default function TrustMeshPage() {
  const [lang, setLang] = useState<LanguageCode>("ar");
  const [darkMode, setDarkMode] = useState<boolean>(true);
  const [activeTab, setActiveTab] = useState<MainTab>("scan");
  const [user, setUser] = useState<PiAuthenticatedUser | null>(null);
  const [isExternalBrowser, setIsExternalBrowser] = useState<boolean>(false);
  const [showConsentModal, setShowConsentModal] = useState<boolean>(false);

  // Live stats & Registry
  const [stats, setStats] = useState<CommunityStats>({
    totalScans: 0,
    flaggedTargets: 0,
    activeGuardians: 0,
  });
  const [reports, setReports] = useState<PublicReportItem[]>([]);
  const [registrySummary, setRegistrySummary] = useState<RegistrySummaryItem[]>(
    []
  );
  const [myProfile, setMyProfile] = useState<ReporterProfileSummary | null>(
    null
  );
  const [reportsLoading, setReportsLoading] = useState<boolean>(false);

  // Tab 1: Scanner state
  const [scanTarget, setScanTarget] = useState<string>("");
  const [scanMemo, setScanMemo] = useState<string>("");
  const [scanLoading, setScanLoading] = useState<boolean>(false);
  const [scanError, setScanError] = useState<string | null>(null);
  const [scanResult, setScanResult] = useState<ThreatScanResult | null>(null);
  const [showScoreGuide, setShowScoreGuide] = useState<boolean>(false);
  const [shareCopied, setShareCopied] = useState<boolean>(false);

  // Tab 2: Reports & New Report Drawer
  const [showNewReportForm, setShowNewReportForm] = useState<boolean>(false);
  const [reportFilter, setReportFilter] = useState<
    "all" | "verified" | "pending"
  >("all");
  const [reportTargetType, setReportTargetType] = useState<"wallet" | "url">(
    "wallet"
  );
  const [reportSuspect, setReportSuspect] = useState<string>("");
  const [reportDate, setReportDate] = useState<string>(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [reportTxHash, setReportTxHash] = useState<string>("");
  const [reportSummary, setReportSummary] = useState<string>("");
  const [reportImage, setReportImage] = useState<string | null>(null);
  const [reportSubmitting, setReportSubmitting] = useState<boolean>(false);
  const [reportFeedback, setReportFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);
  const [previewImageModal, setPreviewImageModal] = useState<string | null>(
    null
  );

  // Tab 3: Trust & Reputation Lookup + Dispute
  const [trustQuery, setTrustQuery] = useState<string>("");
  const [trustLoading, setTrustLoading] = useState<boolean>(false);
  const [trustResult, setTrustResult] = useState<Record<
    string,
    unknown
  > | null>(null);
  const [disputeTarget, setDisputeTarget] = useState<string>("");
  const [disputeReason, setDisputeReason] = useState<string>("");
  const [disputeStatus, setDisputeStatus] = useState<string | null>(null);

  // Tab 4: Settings Legal Accordion
  const [openLegalDoc, setOpenLegalDoc] = useState<
    "privacy" | "terms" | "scoring" | null
  >("scoring");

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
        setRegistrySummary(
          Array.isArray(rData.registrySummary) ? rData.registrySummary : []
        );
        setMyProfile(rData.myProfile || null);
      }
      if (statsRes.ok) {
        const sData = await statsRes.json();
        if (sData?.stats) {
          setStats(sData.stats);
        }
      }
    } catch {
      // Ignore transient network errors
    } finally {
      setReportsLoading(false);
    }
  }, [user]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handlePasteTarget = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (text) setScanTarget(text.trim());
    } catch {
      // Clipboard permission may be restricted
    }
  };

  const executeScan = async (targetVal: string, memoVal: string) => {
    const cleanTarget = targetVal.trim();
    const cleanMemo = memoVal.trim();
    if (!cleanTarget && !cleanMemo) {
      setScanError(
        isAr
          ? "أدخل عنوان محفظة Pi أو رابط موقع أو نص Memo للفحص."
          : isEs
            ? "Ingrese una billetera Pi, URL o texto Memo para escanear."
            : isVi
              ? "Nhập địa chỉ ví Pi, liên kết hoặc Memo để kiểm tra."
              : "Enter a Pi wallet address, website URL, or Memo text to scan."
      );
      return;
    }
    setScanLoading(true);
    setScanError(null);
    setScanResult(null);
    setShareCopied(false);
    try {
      const res = await fetch("/api/scan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          target: cleanTarget,
          memo: cleanMemo,
          isAr,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setScanError(
          data?.error ||
            (isAr ? "تعذر إتمام الفحص حالياً." : "Unable to complete scan.")
        );
        return;
      }
      setScanResult(data as ThreatScanResult);
      setStats((prev) => ({ ...prev, totalScans: prev.totalScans + 1 }));
    } catch {
      setScanError(
        isAr
          ? "حدث خطأ في الاتصال بالشبكة أثناء الفحص."
          : "Network error occurred during scan."
      );
    } finally {
      setScanLoading(false);
    }
  };

  const handleRunScan = async (e: React.FormEvent) => {
    e.preventDefault();
    await executeScan(scanTarget, scanMemo);
  };

  const handleQuickDemoScan = async (
    demoTarget: string,
    demoMemo: string
  ) => {
    setScanTarget(demoTarget);
    setScanMemo(demoMemo);
    await executeScan(demoTarget, demoMemo);
  };

  const handleShareAlert = async () => {
    if (!scanResult) return;
    const statusText =
      scanResult.riskLevel === "malicious"
        ? isAr
          ? "⛔ تحذير أمان مرتفع"
          : "⛔ High Security Warning"
        : scanResult.riskLevel === "suspicious"
          ? isAr
            ? "⚠️ تنبيه حذر"
            : "⚠️ Caution Alert"
          : isAr
            ? "✅ نتيجة فحص آمنة"
            : "✅ Clean Security Check";
    const firstReason = scanResult.reasons?.[0] || "";
    const msg = isAr
      ? `${statusText} عبر TrustMesh:\nالهدف: ${scanResult.target}\nمؤشر الأمان: ${scanResult.safetyScore}%\n${firstReason}\nافحص قبل التحويل عبر: https://trustmesh-security.vercel.app`
      : `${statusText} via TrustMesh:\nTarget: ${scanResult.target}\nSafety Score: ${scanResult.safetyScore}%\n${firstReason}\nVerify before sending: https://trustmesh-security.vercel.app`;
    try {
      if (navigator.share) {
        await navigator.share({ title: "TrustMesh Security Alert", text: msg });
      } else {
        await navigator.clipboard.writeText(msg);
        setShareCopied(true);
        setTimeout(() => setShareCopied(false), 2500);
      }
    } catch {
      // User cancelled share
    }
  };

  const handleEvidenceFileChange = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressImageFile(file);
      setReportImage(compressed);
    } catch {
      setReportFeedback({
        type: "error",
        text: isAr
          ? "تعذر معالجة الصورة. اختر صورة بصيغة PNG أو JPG."
          : "Could not process image. Please choose a PNG or JPG file.",
      });
    }
  };

  const handleSubmitReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user?.accessToken) {
      setReportFeedback({
        type: "error",
        text: isAr
          ? "يرجى ربط حساب Pi أولاً من أعلى الصفحة لإرسال بلاغ موثق."
          : "Please connect your Pi account at the top first to submit a report.",
      });
      return;
    }
    if (!reportSuspect.trim() || !reportSummary.trim()) {
      setReportFeedback({
        type: "error",
        text: isAr
          ? "أدخل عنوان المحفظة أو الرابط ووصف الواقعة."
          : "Please enter the suspect target and incident summary.",
      });
      return;
    }
    setReportSubmitting(true);
    setReportFeedback(null);
    try {
      const res = await fetch("/api/reports", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          targetType: reportTargetType,
          suspectWalletOrUrl: reportSuspect.trim(),
          incidentDate: reportDate,
          txHash: reportTxHash.trim() || undefined,
          summary: reportSummary.trim(),
          evidenceImage: reportImage || undefined,
          authToken: user.accessToken,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setReportFeedback({
          type: "error",
          text:
            res.status === 409
              ? isAr
                ? "لقد أبلغت عن هذا الهدف مسبقاً."
                : "You have already reported this target."
              : data?.error ||
                (isAr ? "تعذر إرسال البلاغ." : "Failed to submit report."),
        });
        return;
      }
      setReportSuspect("");
      setReportTxHash("");
      setReportSummary("");
      setReportImage(null);
      setReportFeedback({
        type: "success",
        text:
          data?.verificationStatus === "on_chain_verified"
            ? isAr
              ? "✅ تم اعتماد البلاغ وتأكيد دليل المعاملة على البلوكشين بنجاح!"
              : "✅ Report verified and confirmed with on-chain transaction proof!"
            : isAr
              ? "✅ تم استلام البلاغ بنجاح وإدراجه في سجل المراجعة المجتمعية."
              : "✅ Report submitted and added to community review.",
      });
      await loadData();
    } catch {
      setReportFeedback({
        type: "error",
        text: isAr
          ? "خطأ في الشبكة أثناء إرسال البلاغ."
          : "Network error while submitting report.",
      });
    } finally {
      setReportSubmitting(false);
    }
  };

  const handleWithdrawOwnReport = async (reportId: string) => {
    if (!user?.accessToken) return;
    try {
      const res = await fetch(
        `/api/reports?reportId=${encodeURIComponent(reportId)}`,
        {
          method: "DELETE",
          headers: { Authorization: `Bearer ${user.accessToken}` },
        }
      );
      if (res.ok) {
        await loadData();
      }
    } catch {
      // Ignore
    }
  };

  const handleTrustSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = trustQuery.trim();
    if (!q) return;
    setTrustLoading(true);
    setTrustResult(null);
    try {
      const res = await fetch(
        `/api/reputation?q=${encodeURIComponent(q)}`,
        { cache: "no-store" }
      );
      if (res.ok) {
        const data = await res.json();
        setTrustResult(data?.result || null);
      }
    } finally {
      setTrustLoading(false);
    }
  };

  const handleSubmitDispute = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!disputeTarget.trim() || !disputeReason.trim()) return;
    setDisputeStatus(null);
    try {
      const res = await fetch("/api/reputation", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          target: disputeTarget.trim(),
          reason: disputeReason.trim(),
        }),
      });
      const data = await res.json();
      if (res.ok) {
        setDisputeTarget("");
        setDisputeReason("");
        setDisputeStatus(
          isAr
            ? `تم تسجيل طلب الاعتراض برقم ${data.disputeId} للمراجعة الفنية.`
            : `Dispute appeal recorded under ID ${data.disputeId} for review.`
        );
      }
    } catch {
      // Ignore
    }
  };

  // Modern Web3 Cyber-Fintech Theme Palette
  const bgPage = darkMode
    ? "radial-gradient(circle at 15% 0%, rgba(124, 58, 237, 0.16), transparent 42%), radial-gradient(circle at 85% 10%, rgba(245, 158, 11, 0.12), transparent 38%), #050811"
    : "radial-gradient(circle at 15% 0%, rgba(124, 58, 237, 0.08), transparent 45%), #f1f5f9";
  const bgCard = darkMode ? "rgba(15, 23, 42, 0.74)" : "rgba(255, 255, 255, 0.92)";
  const bgInput = darkMode ? "rgba(23, 32, 51, 0.88)" : "#f8fafc";
  const textMain = darkMode ? "#f8fafc" : "#0f172a";
  const textSub = darkMode ? "#94a3b8" : "#475569";
  const borderCol = darkMode
    ? "rgba(148, 163, 184, 0.18)"
    : "rgba(15, 23, 42, 0.09)";

  const getTierDisplay = (tier?: CredibilityTier) => {
    switch (tier) {
      case "verified_sentinel":
        return {
          title: isAr ? "حارس شبكة معتمد" : "Verified Sentinel",
          color: "#fbbf24",
          bg: "rgba(245, 158, 11, 0.16)",
        };
      case "trusted_guardian":
        return {
          title: isAr ? "مُبلِّغ موثوق" : "Trusted Guardian",
          color: "#34d399",
          bg: "rgba(16, 185, 129, 0.16)",
        };
      case "low_credibility":
        return {
          title: isAr ? "منخفض المصداقية (مقيّد)" : "Low Credibility (Flagged)",
          color: "#f87171",
          bg: "rgba(239, 68, 68, 0.16)",
        };
      default:
        return {
          title: isAr ? "رائد نشط" : "Active Pioneer",
          color: "#38bdf8",
          bg: "rgba(56, 189, 248, 0.16)",
        };
    }
  };

  const filteredReports = reports.filter((r) => {
    if (reportFilter === "verified") {
      return (
        r.verificationStatus === "on_chain_verified" ||
        r.verificationStatus === "community_verified"
      );
    }
    if (reportFilter === "pending") {
      return r.verificationStatus === "pending_review";
    }
    return true;
  });

  const chainTxCount =
    scanResult && typeof scanResult.chain === "object" && scanResult.chain !== null
      ? Number((scanResult.chain as Record<string, unknown>).recentTxCount ?? 0)
      : null;

  const numericSafetyScore = Number(scanResult?.safetyScore ?? 100);
  const ringCircumference = 2 * Math.PI * 24;
  const ringOffset =
    ringCircumference - (Math.max(0, Math.min(100, numericSafetyScore)) / 100) * ringCircumference;

  return (
    <div
      style={{
        minHeight: "100vh",
        background: bgPage,
        color: textMain,
        fontFamily:
          "system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
        paddingBottom: "94px",
      }}
    >
      {/* Mandatory First-Time Consent & Disclaimer Modal */}
      <ConsentDisclaimerGate
        lang={lang}
        darkMode={darkMode}
        forceOpen={showConsentModal}
        onCloseForce={() => setShowConsentModal(false)}
      />

      {/* Premium Glass App Header */}
      <header
        style={{
          position: "sticky",
          top: 0,
          zIndex: 30,
          background: darkMode
            ? "rgba(5, 8, 17, 0.82)"
            : "rgba(255, 255, 255, 0.88)",
          backdropFilter: "blur(16px)",
          borderBottom: `1px solid ${borderCol}`,
          padding: "11px 16px",
        }}
      >
        <div
          style={{
            maxWidth: "720px",
            margin: "0 auto",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: "8px",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
            <div
              style={{
                width: "38px",
                height: "38px",
                borderRadius: "12px",
                background: "linear-gradient(135deg, #f59e0b 0%, #7c3aed 100%)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontWeight: 900,
                color: "#fff",
                fontSize: "15px",
                boxShadow: "0 6px 20px rgba(124, 58, 237, 0.38)",
              }}
            >
              TM
            </div>
            <div>
              <div
                style={{
                  fontWeight: 900,
                  fontSize: "16px",
                  lineHeight: 1.15,
                  letterSpacing: "-0.01em",
                }}
              >
                TrustMesh{" "}
                <span
                  style={{
                    fontSize: "10px",
                    padding: "2px 6px",
                    borderRadius: "6px",
                    background: "rgba(124, 58, 237, 0.22)",
                    color: "#c4b5fd",
                    verticalAlign: "middle",
                  }}
                >
                  PRO
                </span>
              </div>
              <div style={{ fontSize: "11px", color: textSub }}>
                {isAr
                  ? "درع أمان Web3 لمنظومة Pi"
                  : isEs
                    ? "Escudo Web3 del Ecosistema Pi"
                    : isVi
                      ? "Lá chắn Bảo mật Hệ sinh thái Pi"
                      : "Pi Ecosystem Web3 Security Shield"}
              </div>
            </div>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
            <select
              aria-label="Language"
              value={lang}
              onChange={(e) => setLang(e.target.value as LanguageCode)}
              style={{
                padding: "5px 8px",
                borderRadius: "10px",
                border: `1px solid ${borderCol}`,
                background: bgInput,
                color: textMain,
                fontSize: "11px",
                fontWeight: 700,
                cursor: "pointer",
              }}
            >
              <option value="ar">AR 🇪🇬</option>
              <option value="en">EN 🌐</option>
              <option value="es">ES 🇪🇸</option>
              <option value="vi">VI 🇻🇳</option>
            </select>

            <button
              type="button"
              onClick={() => setDarkMode((prev) => !prev)}
              aria-label="Toggle Theme"
              style={{
                width: "32px",
                height: "32px",
                borderRadius: "10px",
                border: `1px solid ${borderCol}`,
                background: bgInput,
                color: textMain,
                fontSize: "13px",
                cursor: "pointer",
              }}
            >
              {darkMode ? "☀️" : "🌙"}
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Container */}
      <main
        style={{
          maxWidth: "720px",
          margin: "0 auto",
          padding: "16px 14px 24px",
          display: "grid",
          gap: "15px",
        }}
      >
        {/* Account Connection Card */}
        <PiAuthGate
          user={user}
          onUserChange={setUser}
          onSdkEnvironmentChange={(inPi) => setIsExternalBrowser(!inPi)}
          myProfile={myProfile}
          lang={lang}
          theme={darkMode ? "dark" : "light"}
        />

        {/* Glass KPI Impact Cards */}
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(3, 1fr)",
            gap: "10px",
          }}
        >
          <div
            style={{
              background: bgCard,
              backdropFilter: "blur(14px)",
              border: `1px solid ${borderCol}`,
              borderRadius: "16px",
              padding: "12px 10px",
              textAlign: "center",
              boxShadow: "0 8px 24px -12px rgba(0,0,0,0.4)",
            }}
          >
            <div style={{ fontWeight: 900, fontSize: "18px", color: "#f59e0b" }}>
              {stats.totalScans}
            </div>
            <div style={{ fontSize: "11px", color: textSub, marginTop: "2px" }}>
              {isAr ? "عملية فحص حية" : "Live Scans"}
            </div>
          </div>

          <div
            style={{
              background: bgCard,
              backdropFilter: "blur(14px)",
              border: `1px solid ${borderCol}`,
              borderRadius: "16px",
              padding: "12px 10px",
              textAlign: "center",
              boxShadow: "0 8px 24px -12px rgba(0,0,0,0.4)",
            }}
          >
            <div style={{ fontWeight: 900, fontSize: "18px", color: "#f87171" }}>
              {registrySummary.length}
            </div>
            <div style={{ fontSize: "11px", color: textSub, marginTop: "2px" }}>
              {isAr ? "هدف مرصود" : "Flagged Targets"}
            </div>
          </div>

          <div
            style={{
              background: bgCard,
              backdropFilter: "blur(14px)",
              border: `1px solid ${borderCol}`,
              borderRadius: "16px",
              padding: "12px 10px",
              textAlign: "center",
              boxShadow: "0 8px 24px -12px rgba(0,0,0,0.4)",
            }}
          >
            <div style={{ fontWeight: 900, fontSize: "18px", color: "#34d399" }}>
              {stats.activeGuardians}
            </div>
            <div style={{ fontSize: "11px", color: textSub, marginTop: "2px" }}>
              {isAr ? "حارس مساهم" : "Active Guardians"}
            </div>
          </div>
        </div>

        {/* =========================================================
            TAB 1: SMART SECURITY SCANNER (HERO EXPERIENCE)
           ========================================================= */}
        {activeTab === "scan" && (
          <section
            style={{
              background: bgCard,
              backdropFilter: "blur(16px)",
              border: "1px solid rgba(245, 158, 11, 0.25)",
              borderRadius: "22px",
              padding: "18px",
              display: "grid",
              gap: "15px",
              boxShadow:
                "0 20px 45px -20px rgba(0, 0, 0, 0.55), 0 0 28px rgba(245, 158, 11, 0.08)",
            }}
          >
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "flex-start",
                gap: "10px",
              }}
            >
              <div>
                <div
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "6px",
                    fontSize: "10.5px",
                    fontWeight: 800,
                    padding: "3px 10px",
                    borderRadius: "999px",
                    background: "rgba(16, 185, 129, 0.14)",
                    color: "#34d399",
                    marginBottom: "6px",
                  }}
                >
                  <span>●</span>
                  <span>
                    {isAr
                      ? "متصل مباشرة بشبكة Pi Horizon & RPC"
                      : "Live Pi Horizon & RPC Engine"}
                  </span>
                </div>
                <h1 style={{ margin: 0, fontSize: "18px", fontWeight: 900 }}>
                  {isAr
                    ? "افحص المحفظة أو الرابط قبل التحويل"
                    : "Verify Wallet or Link Before Sending"}
                </h1>
                <p
                  style={{
                    margin: "4px 0 0",
                    fontSize: "12.5px",
                    color: textSub,
                    lineHeight: 1.55,
                  }}
                >
                  {isAr
                    ? "تحليل لحظي للمعاملات على السلسلة + كشف روابط التصيّد في الـ Memo + مطابقة سجل البلاغات الموثقة."
                    : "Real-time on-chain inspection, Memo phishing detection, and verified threat registry matching."}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowScoreGuide((prev) => !prev)}
                style={{
                  padding: "6px 10px",
                  borderRadius: "10px",
                  border: `1px solid ${borderCol}`,
                  background: bgInput,
                  color: textSub,
                  fontSize: "11px",
                  fontWeight: 700,
                  cursor: "pointer",
                  whiteSpace: "nowrap",
                }}
              >
                {isAr ? "كيف يُحسب؟ ⓘ" : "Scoring ⓘ"}
              </button>
            </div>

            {/* One-Click Demo Scenarios for Instant Testing */}
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: "6px",
                flexWrap: "wrap",
              }}
            >
              <span style={{ fontSize: "11px", color: textSub, fontWeight: 700 }}>
                {isAr ? "تجربة سريعة:" : "Quick Test:"}
              </span>
              <button
                type="button"
                onClick={() =>
                  handleQuickDemoScan("https://pinet.com", "")
                }
                style={{
                  padding: "4px 10px",
                  borderRadius: "999px",
                  border: "1px solid rgba(16, 185, 129, 0.35)",
                  background: "rgba(16, 185, 129, 0.1)",
                  color: "#34d399",
                  fontSize: "11px",
                  fontWeight: 700,
                  cursor: "pointer",
                }}
              >
                {isAr ? "✅ نطاق موثوق" : "✅ Trusted Domain"}
              </button>
              <button
                type="button"
                onClick={() =>
                  handleQuickDemoScan(
                    "https://pi-network-airdrop-claim.xyz",
                    "Claim your 314 Pi bonus reward now!"
                  )
                }
                style={{
                  padding: "4px 10px",
                  borderRadius: "999px",
                  border: "1px solid rgba(239, 68, 68, 0.35)",
                  background: "rgba(239, 68, 68, 0.1)",
                  color: "#fca5a5",
                  fontSize: "11px",
                  fontWeight: 700,
                  cursor: "pointer",
                }}
              >
                {isAr ? "⛔ رابط تصيّد" : "⛔ Phishing Link"}
              </button>
              <button
                type="button"
                onClick={() =>
                  handleQuickDemoScan(
                    "",
                    "Verify wallet at http://minepi-unlock.top to unlock balance"
                  )
                }
                style={{
                  padding: "4px 10px",
                  borderRadius: "999px",
                  border: "1px solid rgba(245, 158, 11, 0.35)",
                  background: "rgba(245, 158, 11, 0.1)",
                  color: "#fbbf24",
                  fontSize: "11px",
                  fontWeight: 700,
                  cursor: "pointer",
                }}
              >
                {isAr ? "⚠️ Memo مشبوه" : "⚠️ Phishing Memo"}
              </button>
            </div>

            {showScoreGuide && (
              <div
                style={{
                  background: bgInput,
                  borderRadius: "14px",
                  padding: "13px",
                  fontSize: "12px",
                  lineHeight: 1.65,
                  color: textSub,
                  border: `1px solid ${borderCol}`,
                }}
              >
                <div style={{ fontWeight: 800, color: textMain, marginBottom: "4px" }}>
                  {isAr
                    ? "دليل قراءة مؤشر الأمان (0% إلى 100%):"
                    : "Safety Score Guide (0% to 100%):"}
                </div>
                <div>
                  • <strong style={{ color: "#34d399" }}>85% – 100%:</strong>{" "}
                  {isAr
                    ? "سجل نظيف بدون بلاغات مؤكدة أو روابط تصيّد."
                    : "Clean history with no confirmed reports or phishing cues."}
                </div>
                <div>
                  • <strong style={{ color: "#fbbf24" }}>50% – 84%:</strong>{" "}
                  {isAr
                    ? "يتطلب الحذر (بلاغ فردي قيد المراجعة أو نشاط غير معتاد)."
                    : "Exercise caution (pending single report or unusual activity)."}
                </div>
                <div>
                  • <strong style={{ color: "#f87171" }}>0% – 49%:</strong>{" "}
                  {isAr
                    ? "خطر مرتفع (بلاغات مدعومة بأدلة معاملات أو روابط احتيالية)."
                    : "High risk (on-chain verified reports or explicit phishing links)."}
                </div>
              </div>
            )}

            <form onSubmit={handleRunScan} style={{ display: "grid", gap: "11px" }}>
              <div>
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    marginBottom: "6px",
                  }}
                >
                  <label style={{ fontSize: "12.5px", fontWeight: 700 }}>
                    {isAr
                      ? "عنوان محفظة Pi (G... / M...) أو رابط موقع"
                      : "Pi Wallet Address (G... / M...) or Website URL"}
                  </label>
                  <button
                    type="button"
                    onClick={handlePasteTarget}
                    style={{
                      background: "rgba(245, 158, 11, 0.14)",
                      border: "none",
                      borderRadius: "7px",
                      padding: "3px 8px",
                      color: "#f59e0b",
                      fontSize: "11px",
                      fontWeight: 800,
                      cursor: "pointer",
                    }}
                  >
                    {isAr ? "لصق سريع 📋" : "Paste 📋"}
                  </button>
                </div>
                <input
                  type="text"
                  value={scanTarget}
                  onChange={(e) => setScanTarget(e.target.value)}
                  placeholder={
                    isAr
                      ? "الصق عنوان المحفظة أو الرابط هنا..."
                      : "Paste wallet address or URL here..."
                  }
                  style={{
                    width: "100%",
                    boxSizing: "border-box",
                    padding: "12px 14px",
                    borderRadius: "13px",
                    border: `1px solid ${borderCol}`,
                    background: bgInput,
                    color: textMain,
                    fontSize: "13.5px",
                  }}
                />
              </div>

              <div>
                <label
                  style={{
                    display: "block",
                    fontSize: "12.5px",
                    fontWeight: 700,
                    marginBottom: "6px",
                  }}
                >
                  {isAr
                    ? "نص رسالة المعاملة (Memo) — اختياري"
                    : "Transaction Memo Text — Optional"}
                </label>
                <input
                  type="text"
                  value={scanMemo}
                  onChange={(e) => setScanMemo(e.target.value)}
                  placeholder={
                    isAr
                      ? "الصق نص الـ Memo المرفق لفحصه من الروابط الاحتيالية..."
                      : "Paste Memo text to check for phishing links..."
                  }
                  style={{
                    width: "100%",
                    boxSizing: "border-box",
                    padding: "12px 14px",
                    borderRadius: "13px",
                    border: `1px solid ${borderCol}`,
                    background: bgInput,
                    color: textMain,
                    fontSize: "13.5px",
                  }}
                />
              </div>

              <button
                type="submit"
                disabled={scanLoading}
                style={{
                  padding: "13px",
                  borderRadius: "14px",
                  border: "none",
                  background: "linear-gradient(135deg, #f59e0b 0%, #ea580c 100%)",
                  color: "#ffffff",
                  fontWeight: 900,
                  fontSize: "14.5px",
                  cursor: scanLoading ? "wait" : "pointer",
                  opacity: scanLoading ? 0.75 : 1,
                  boxShadow: "0 10px 25px -8px rgba(245, 158, 11, 0.55)",
                }}
              >
                {scanLoading
                  ? isAr
                    ? "جاري الفحص العميق..."
                    : "Running Deep Scan..."
                  : isAr
                    ? "🛡️ بدء الفحص الأمني الشامل"
                    : "🛡️ Run Comprehensive Security Scan"}
              </button>
            </form>

            {scanError && (
              <div
                style={{
                  padding: "12px",
                  borderRadius: "12px",
                  background: "rgba(239, 68, 68, 0.16)",
                  border: "1px solid rgba(239, 68, 68, 0.35)",
                  color: "#fca5a5",
                  fontSize: "12.5px",
                }}
              >
                {scanError}
              </div>
            )}

            {scanResult && (
              <div
                style={{
                  background: darkMode
                    ? "rgba(9, 14, 28, 0.85)"
                    : "rgba(248, 250, 252, 0.96)",
                  borderRadius: "18px",
                  padding: "16px",
                  border: `1px solid ${
                    scanResult.riskLevel === "malicious"
                      ? "rgba(239,68,68,0.5)"
                      : scanResult.riskLevel === "suspicious"
                        ? "rgba(245,158,11,0.5)"
                        : "rgba(16,185,129,0.5)"
                  }`,
                  display: "grid",
                  gap: "13px",
                }}
              >
                {/* Animated SVG Safety Gauge + Verdict */}
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: "12px",
                  }}
                >
                  <div>
                    <div
                      style={{
                        fontWeight: 900,
                        fontSize: "15px",
                        color:
                          scanResult.riskLevel === "malicious"
                            ? "#f87171"
                            : scanResult.riskLevel === "suspicious"
                              ? "#fbbf24"
                              : "#34d399",
                      }}
                    >
                      {scanResult.riskLevel === "malicious"
                        ? isAr
                          ? "⛔ خطر مرتفع — تجنب التحويل"
                          : "⛔ High Risk — Do Not Send"
                        : scanResult.riskLevel === "suspicious"
                          ? isAr
                            ? "⚠️ يتطلب الحذر"
                            : "⚠️ Caution Advised"
                          : isAr
                            ? "✅ سجل نظيف وآمن مبدئياً"
                            : "✅ Clean & Safe"}
                    </div>
                    <div
                      style={{
                        fontSize: "11.5px",
                        color: textSub,
                        marginTop: "3px",
                        wordBreak: "break-all",
                      }}
                    >
                      {scanResult.target}
                    </div>
                  </div>

                  {/* Circular SVG Gauge */}
                  <div
                    style={{
                      position: "relative",
                      width: "60px",
                      height: "60px",
                      flexShrink: 0,
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    <svg width="60" height="60" style={{ transform: "rotate(-90deg)" }}>
                      <circle
                        cx="30"
                        cy="30"
                        r="24"
                        stroke={darkMode ? "#1e293b" : "#e2e8f0"}
                        strokeWidth="5"
                        fill="transparent"
                      />
                      <circle
                        cx="30"
                        cy="30"
                        r="24"
                        stroke={
                          scanResult.riskLevel === "malicious"
                            ? "#ef4444"
                            : scanResult.riskLevel === "suspicious"
                              ? "#f59e0b"
                              : "#10b981"
                        }
                        strokeWidth="5"
                        strokeDasharray={ringCircumference}
                        strokeDashoffset={ringOffset}
                        strokeLinecap="round"
                        fill="transparent"
                      />
                    </svg>
                    <span
                      style={{
                        position: "absolute",
                        fontWeight: 900,
                        fontSize: "12.5px",
                      }}
                    >
                      {numericSafetyScore}%
                    </span>
                  </div>
                </div>

                {/* Detailed Findings */}
                <ul
                  style={{
                    margin: 0,
                    paddingInlineStart: "18px",
                    display: "grid",
                    gap: "6px",
                    fontSize: "12.5px",
                    lineHeight: 1.65,
                  }}
                >
                  {(scanResult.reasons || []).map((r, i) => (
                    <li key={i}>{r}</li>
                  ))}
                </ul>

                {/* Share Warning / Certificate Footer */}
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    paddingTop: "10px",
                    borderTop: `1px solid ${borderCol}`,
                    gap: "8px",
                  }}
                >
                  <span style={{ fontSize: "11px", color: textSub }}>
                    {chainTxCount !== null
                      ? isAr
                        ? `تم فحص ${chainTxCount} معاملة على الشبكة`
                        : `Scanned ${chainTxCount} on-chain tx`
                      : isAr
                        ? "تحليل أمني فوري"
                        : "Instant check"}
                  </span>
                  <button
                    type="button"
                    onClick={handleShareAlert}
                    style={{
                      padding: "7px 12px",
                      borderRadius: "10px",
                      border: "1px solid rgba(245, 158, 11, 0.35)",
                      background: "rgba(245, 158, 11, 0.12)",
                      color: "#fbbf24",
                      fontSize: "11.5px",
                      fontWeight: 800,
                      cursor: "pointer",
                    }}
                  >
                    {shareCopied
                      ? isAr
                        ? "✓ تم نسخ الشهادة"
                        : "✓ Copied"
                      : isAr
                        ? "مشاركة بطاقة الفحص ↗"
                        : "Share Trust Card ↗"}
                  </button>
                </div>
              </div>
            )}
          </section>
        )}

        {/* =========================================================
            TAB 2: ECOSYSTEM APP REPUTATION RADAR (NEW)
           ========================================================= */}
        {activeTab === "apps" && (
          <AppReputationHub user={user} lang={lang} darkMode={darkMode} />
        )}

        {/* =========================================================
            TAB 3: VERIFIED REPORTS & EVIDENCE SUBMISSION
           ========================================================= */}
        {activeTab === "reports" && (
          <section style={{ display: "grid", gap: "12px" }}>
            <div
              style={{
                background: bgCard,
                backdropFilter: "blur(14px)",
                border: `1px solid ${borderCol}`,
                borderRadius: "18px",
                padding: "15px",
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                gap: "10px",
              }}
            >
              <div>
                <h2 style={{ margin: 0, fontSize: "15.5px", fontWeight: 900 }}>
                  {isAr ? "سجل البلاغات المجتمعية" : "Community Threat Registry"}
                </h2>
                <div style={{ fontSize: "11.5px", color: textSub }}>
                  {isAr
                    ? "تُخفى هويات المُبلِّغين لحماية خصوصيتهم وتُوثَّق الأدلة."
                    : "Reporter identities are anonymized for safety; evidence is verified."}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowNewReportForm((prev) => !prev)}
                style={{
                  padding: "9px 13px",
                  borderRadius: "11px",
                  border: "none",
                  background: "linear-gradient(135deg, #f59e0b, #d97706)",
                  color: "#111827",
                  fontWeight: 800,
                  fontSize: "12px",
                  cursor: "pointer",
                  whiteSpace: "nowrap",
                }}
              >
                {showNewReportForm
                  ? isAr
                    ? "إغلاق النموذج"
                    : "Close Form"
                  : isAr
                    ? "+ بلاغ جديد"
                    : "+ New Report"}
              </button>
            </div>

            {showNewReportForm && (
              <form
                onSubmit={handleSubmitReport}
                style={{
                  background: bgCard,
                  backdropFilter: "blur(14px)",
                  border: `1px solid ${borderCol}`,
                  borderRadius: "18px",
                  padding: "16px",
                  display: "grid",
                  gap: "11px",
                }}
              >
                <div style={{ fontWeight: 800, fontSize: "14px" }}>
                  {isAr
                    ? "تقديم بلاغ أمني مدعوم بالأدلة"
                    : "Submit Evidence-Backed Security Report"}
                </div>
                {isExternalBrowser && !user && (
                  <div
                    style={{
                      padding: "10px",
                      borderRadius: "10px",
                      background: "rgba(245, 158, 11, 0.14)",
                      color: "#fbbf24",
                      fontSize: "12px",
                    }}
                  >
                    {isAr
                      ? "ملاحظة: إرسال البلاغات يتطلب فتح التطبيق داخل متصفح Pi الرسمي وربط حسابك لمنع البلاغات الوهمية."
                      : "Note: Submitting reports requires opening in official Pi Browser and connecting your account."}
                  </div>
                )}
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "8px" }}>
                  <button
                    type="button"
                    onClick={() => setReportTargetType("wallet")}
                    style={{
                      padding: "9px",
                      borderRadius: "10px",
                      border: `1px solid ${borderCol}`,
                      background:
                        reportTargetType === "wallet"
                          ? "rgba(245,158,11,0.2)"
                          : bgInput,
                      color: textMain,
                      fontWeight: 700,
                      fontSize: "12px",
                      cursor: "pointer",
                    }}
                  >
                    {isAr ? "محفظة Pi" : "Pi Wallet"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setReportTargetType("url")}
                    style={{
                      padding: "9px",
                      borderRadius: "10px",
                      border: `1px solid ${borderCol}`,
                      background:
                        reportTargetType === "url"
                          ? "rgba(245,158,11,0.2)"
                          : bgInput,
                      color: textMain,
                      fontWeight: 700,
                      fontSize: "12px",
                      cursor: "pointer",
                    }}
                  >
                    {isAr ? "رابط تصيّد" : "Phishing URL"}
                  </button>
                </div>
                <input
                  type="text"
                  value={reportSuspect}
                  onChange={(e) => setReportSuspect(e.target.value)}
                  placeholder={
                    reportTargetType === "wallet"
                      ? isAr
                        ? "عنوان المحفظة المُبلَّغ عنها (G...)"
                        : "Suspect Pi wallet address (G...)"
                      : isAr
                        ? "الرابط المشبوه (https://...)"
                        : "Suspect URL (https://...)"
                  }
                  style={{
                    width: "100%",
                    boxSizing: "border-box",
                    padding: "11px 12px",
                    borderRadius: "11px",
                    border: `1px solid ${borderCol}`,
                    background: bgInput,
                    color: textMain,
                    fontSize: "12.5px",
                  }}
                />
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "8px" }}>
                  <input
                    type="date"
                    value={reportDate}
                    onChange={(e) => setReportDate(e.target.value)}
                    style={{
                      width: "100%",
                      boxSizing: "border-box",
                      padding: "10px 12px",
                      borderRadius: "11px",
                      border: `1px solid ${borderCol}`,
                      background: bgInput,
                      color: textMain,
                      fontSize: "12px",
                    }}
                  />
                  <input
                    type="text"
                    value={reportTxHash}
                    onChange={(e) => setReportTxHash(e.target.value)}
                    placeholder={
                      isAr
                        ? "معرّف المعاملة Tx Hash (اختياري)"
                        : "Tx Hash proof (Optional)"
                    }
                    style={{
                      width: "100%",
                      boxSizing: "border-box",
                      padding: "10px 12px",
                      borderRadius: "11px",
                      border: `1px solid ${borderCol}`,
                      background: bgInput,
                      color: textMain,
                      fontSize: "12px",
                    }}
                  />
                </div>
                <textarea
                  rows={3}
                  value={reportSummary}
                  onChange={(e) => setReportSummary(e.target.value)}
                  placeholder={
                    isAr
                      ? "اشرح تفاصيل الواقعة بوضوح (بدون إدراج أرقام هواتف أو بيانات شخصية)..."
                      : "Describe the incident clearly (do not include phone numbers or personal PII)..."
                  }
                  style={{
                    width: "100%",
                    boxSizing: "border-box",
                    padding: "11px 12px",
                    borderRadius: "11px",
                    border: `1px solid ${borderCol}`,
                    background: bgInput,
                    color: textMain,
                    fontSize: "12.5px",
                    resize: "vertical",
                  }}
                />
                <div
                  style={{
                    background: bgInput,
                    padding: "10px",
                    borderRadius: "11px",
                    border: `1px dashed ${borderCol}`,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: "8px",
                    flexWrap: "wrap",
                  }}
                >
                  <label
                    style={{
                      fontSize: "12px",
                      fontWeight: 700,
                      cursor: "pointer",
                      color: "#f59e0b",
                    }}
                  >
                    {isAr
                      ? "📎 إرفاق لقطة شاشة للإثبات (اختياري)"
                      : "📎 Attach Evidence Screenshot (Optional)"}
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleEvidenceFileChange}
                      style={{ display: "none" }}
                    />
                  </label>
                  {reportImage && (
                    <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                      <span style={{ fontSize: "11px", color: "#34d399" }}>
                        {isAr ? "✓ تم ضغط وإرفاق الصورة" : "✓ Image attached"}
                      </span>
                      <button
                        type="button"
                        onClick={() => setReportImage(null)}
                        style={{
                          background: "transparent",
                          border: "none",
                          color: "#f87171",
                          fontSize: "11px",
                          cursor: "pointer",
                        }}
                      >
                        ✕
                      </button>
                    </div>
                  )}
                </div>
                {reportFeedback && (
                  <div
                    style={{
                      padding: "10px",
                      borderRadius: "10px",
                      fontSize: "12px",
                      background:
                        reportFeedback.type === "success"
                          ? "rgba(16,185,129,0.16)"
                          : "rgba(239,68,68,0.16)",
                      color:
                        reportFeedback.type === "success"
                          ? "#34d399"
                          : "#fca5a5",
                    }}
                  >
                    {reportFeedback.text}
                  </div>
                )}
                <button
                  type="submit"
                  disabled={reportSubmitting}
                  style={{
                    padding: "12px",
                    borderRadius: "12px",
                    border: "none",
                    background: "linear-gradient(135deg, #f59e0b, #d97706)",
                    color: "#111827",
                    fontWeight: 800,
                    fontSize: "13px",
                    cursor: reportSubmitting ? "wait" : "pointer",
                  }}
                >
                  {reportSubmitting
                    ? isAr
                      ? "جاري التحقق والحفظ..."
                      : "Verifying & Saving..."
                    : isAr
                      ? "إرسال البلاغ الموثق"
                      : "Submit Verified Report"}
                </button>
              </form>
            )}

            <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}>
              {(
                [
                  { id: "all", ar: "الكل", en: "All" },
                  { id: "verified", ar: "مؤكدة بالأدلة", en: "Verified" },
                  { id: "pending", ar: "قيد المراجعة", en: "Pending Review" },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setReportFilter(f.id)}
                  style={{
                    padding: "6px 13px",
                    borderRadius: "999px",
                    border: `1px solid ${borderCol}`,
                    background: reportFilter === f.id ? "#f59e0b" : bgCard,
                    color: reportFilter === f.id ? "#111827" : textSub,
                    fontWeight: 700,
                    fontSize: "11.5px",
                    cursor: "pointer",
                  }}
                >
                  {isAr ? f.ar : f.en}
                </button>
              ))}
            </div>

            {reportsLoading ? (
              <div style={{ textAlign: "center", padding: "20px", color: textSub, fontSize: "13px" }}>
                {isAr ? "جاري تحميل السجل..." : "Loading registry..."}
              </div>
            ) : filteredReports.length === 0 ? (
              <div
                style={{
                  background: bgCard,
                  border: `1px solid ${borderCol}`,
                  borderRadius: "16px",
                  padding: "20px",
                  textAlign: "center",
                  color: textSub,
                  fontSize: "13px",
                }}
              >
                {isAr
                  ? "لا توجد بلاغات مطابقة لهذا التصنيف حالياً."
                  : "No reports matching this filter yet."}
              </div>
            ) : (
              <div style={{ display: "grid", gap: "10px" }}>
                {filteredReports.map((rep, idx) => {
                  const repId = String(rep.reportId || rep.id || `rep-${idx}`);
                  const repTier = rep.reporterTier as CredibilityTier | undefined;
                  const tierBadge = getTierDisplay(repTier);
                  const repDate = String(rep.incidentDate || rep.createdAt || "");
                  const repTarget = String(rep.suspectWalletOrUrl || rep.target || "");
                  const repSummaryText = String(rep.summary || rep.description || "");
                  const repEvidenceImg =
                    typeof rep.evidenceImage === "string"
                      ? rep.evidenceImage
                      : typeof rep.evidence === "string" &&
                          rep.evidence.startsWith("data:image")
                        ? rep.evidence
                        : null;
                  const repScore =
                    typeof rep.reporterCredibilityScore === "number"
                      ? rep.reporterCredibilityScore
                      : null;

                  return (
                    <div
                      key={repId}
                      style={{
                        background: bgCard,
                        backdropFilter: "blur(14px)",
                        border: `1px solid ${borderCol}`,
                        borderRadius: "16px",
                        padding: "14px",
                        display: "grid",
                        gap: "8px",
                      }}
                    >
                      <div
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "center",
                          gap: "6px",
                          flexWrap: "wrap",
                        }}
                      >
                        <span
                          style={{
                            fontSize: "11px",
                            fontWeight: 800,
                            padding: "3px 9px",
                            borderRadius: "999px",
                            background:
                              rep.verificationStatus === "on_chain_verified"
                                ? "rgba(16,185,129,0.16)"
                                : rep.verificationStatus === "community_verified"
                                  ? "rgba(245,158,11,0.16)"
                                  : "rgba(148,163,184,0.16)",
                            color:
                              rep.verificationStatus === "on_chain_verified"
                                ? "#34d399"
                                : rep.verificationStatus === "community_verified"
                                  ? "#fbbf24"
                                  : textSub,
                          }}
                        >
                          {rep.verificationStatus === "on_chain_verified"
                            ? isAr
                              ? "✓ مؤكد على البلوكشين"
                              : "✓ On-Chain Verified"
                            : rep.verificationStatus === "community_verified"
                              ? isAr
                                ? "✓ مؤكد مجتمعياً"
                                : "✓ Community Verified"
                              : isAr
                                ? "⏳ قيد المراجعة"
                                : "⏳ Pending Review"}
                        </span>
                        <span style={{ fontSize: "11px", color: textSub }}>
                          {repId} • {repDate}
                        </span>
                      </div>
                      <div
                        style={{
                          fontFamily: "monospace",
                          fontSize: "12px",
                          wordBreak: "break-all",
                          color: "#fca5a5",
                          background: bgInput,
                          padding: "8px 10px",
                          borderRadius: "9px",
                        }}
                      >
                        {repTarget}
                      </div>
                      <p style={{ margin: 0, fontSize: "12.5px", lineHeight: 1.6 }}>
                        {repSummaryText}
                      </p>
                      {repEvidenceImg && (
                        <div>
                          <button
                            type="button"
                            onClick={() => setPreviewImageModal(repEvidenceImg)}
                            style={{
                              padding: "5px 10px",
                              borderRadius: "8px",
                              border: `1px solid ${borderCol}`,
                              background: bgInput,
                              color: "#38bdf8",
                              fontSize: "11.5px",
                              fontWeight: 700,
                              cursor: "pointer",
                            }}
                          >
                            {isAr
                              ? "🖼️ عرض صورة الإثبات المرفقة"
                              : "🖼️ View Attached Evidence"}
                          </button>
                        </div>
                      )}
                      <div
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "center",
                          paddingTop: "6px",
                          borderTop: `1px solid ${borderCol}`,
                          fontSize: "11px",
                          color: textSub,
                        }}
                      >
                        <span>
                          {rep.reporterAlias} •{" "}
                          <span style={{ color: tierBadge.color }}>
                            {tierBadge.title}
                            {repScore !== null ? ` (${repScore}%)` : ""}
                          </span>
                        </span>
                        {Boolean(rep.isOwnReport) && (
                          <button
                            type="button"
                            onClick={() => handleWithdrawOwnReport(repId)}
                            style={{
                              background: "transparent",
                              border: "none",
                              color: "#f87171",
                              fontSize: "11px",
                              fontWeight: 700,
                              cursor: "pointer",
                            }}
                          >
                            {isAr ? "سحب بلاغي" : "Withdraw"}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {/* =========================================================
            TAB 4: CREDIBILITY & REPUTATION CENTER
           ========================================================= */}
        {activeTab === "trust" && (
          <section style={{ display: "grid", gap: "12px" }}>
            <div
              style={{
                background: bgCard,
                backdropFilter: "blur(14px)",
                border: `1px solid ${borderCol}`,
                borderRadius: "18px",
                padding: "16px",
                display: "grid",
                gap: "12px",
              }}
            >
              <div>
                <h2 style={{ margin: 0, fontSize: "15.5px", fontWeight: 900 }}>
                  {isAr
                    ? "مركز المصداقية ومكافحة البلاغات الكاذبة"
                    : "Credibility & Anti-Abuse Center"}
                </h2>
                <p style={{ margin: "3px 0 0", fontSize: "12px", color: textSub }}>
                  {isAr
                    ? "ابحث برمز المُبلِّغ (مثل Pioneer #4594) أو عنوان المحفظة للتحقق من سجل المصداقية."
                    : "Search by Pioneer alias (e.g. Pioneer #4594) or wallet address to inspect accuracy history."}
                </p>
              </div>
              <form onSubmit={handleTrustSearch} style={{ display: "flex", gap: "8px" }}>
                <input
                  type="text"
                  value={trustQuery}
                  onChange={(e) => setTrustQuery(e.target.value)}
                  placeholder={
                    isAr
                      ? "مثال: Pioneer #4594 أو G..."
                      : "e.g. Pioneer #4594 or G..."
                  }
                  style={{
                    flex: 1,
                    padding: "10px 12px",
                    borderRadius: "11px",
                    border: `1px solid ${borderCol}`,
                    background: bgInput,
                    color: textMain,
                    fontSize: "12.5px",
                  }}
                />
                <button
                  type="submit"
                  disabled={trustLoading}
                  style={{
                    padding: "10px 15px",
                    borderRadius: "11px",
                    border: "none",
                    background: "#f59e0b",
                    color: "#111827",
                    fontWeight: 800,
                    fontSize: "12.5px",
                    cursor: "pointer",
                  }}
                >
                  {isAr ? "بحث" : "Check"}
                </button>
              </form>
              {trustResult && (
                <div
                  style={{
                    background: bgInput,
                    borderRadius: "12px",
                    padding: "12px",
                    fontSize: "12.5px",
                    display: "grid",
                    gap: "6px",
                  }}
                >
                  {trustResult.kind === "reporter" ? (
                    <>
                      <div style={{ fontWeight: 800, fontSize: "14px" }}>
                        {String(trustResult.alias)} —{" "}
                        {isAr ? "نسبة المصداقية:" : "Credibility:"}{" "}
                        <span
                          style={{
                            color: trustResult.isFlaggedSpammer
                              ? "#f87171"
                              : "#34d399",
                          }}
                        >
                          {String(trustResult.credibilityScore)}%
                        </span>
                      </div>
                      {Boolean(trustResult.isFlaggedSpammer) && (
                        <div style={{ color: "#f87171", fontWeight: 700 }}>
                          {isAr
                            ? "⚠️ تنبيه: هذا الحساب مصنّف كمُبلِّغ منخفض المصداقية بسبب بلاغات غير دقيقة، وتم تجميد تأثير بلاغاته."
                            : "⚠️ Warning: Flagged for inaccurate/spam reports. Report impact is frozen."}
                        </div>
                      )}
                      <div style={{ color: textSub }}>
                        {isAr
                          ? `إجمالي البلاغات: ${trustResult.totalReports} • مؤكدة بالأدلة: ${trustResult.verifiedReports} • مرفوضة: ${trustResult.rejectedOrDisputedReports}`
                          : `Total Reports: ${trustResult.totalReports} • Verified: ${trustResult.verifiedReports} • Rejected: ${trustResult.rejectedOrDisputedReports}`}
                      </div>
                    </>
                  ) : trustResult.kind === "target" ? (
                    <>
                      <div style={{ fontWeight: 800, color: "#fca5a5" }}>
                        {isAr ? "هدف مسجل في قائمة الرصد" : "Registered Flagged Target"}
                      </div>
                      <div style={{ color: textSub }}>
                        {isAr
                          ? `عدد المُبلِّغين: ${trustResult.reportersCount} • مؤشر الأمان: ${trustResult.safetyScore}%`
                          : `Reporters: ${trustResult.reportersCount} • Safety Score: ${trustResult.safetyScore}%`}
                      </div>
                    </>
                  ) : (
                    <div style={{ color: textSub }}>
                      {isAr
                        ? "لا توجد سجلات سلبية أو قيود مسجلة لهذا الإدخال."
                        : "No negative records or flags found for this query."}
                    </div>
                  )}
                </div>
              )}
              <div
                style={{
                  background: bgInput,
                  borderRadius: "12px",
                  padding: "12px",
                  fontSize: "12px",
                  lineHeight: 1.65,
                  color: textSub,
                }}
              >
                <div style={{ fontWeight: 800, color: textMain, marginBottom: "4px" }}>
                  {isAr
                    ? "كيف يحمي النظام الرواد من البلاغات الكيدية؟"
                    : "How TrustMesh Prevents False & Malicious Reports:"}
                </div>
                <div>
                  1.{" "}
                  {isAr
                    ? "البلاغات الفردية بدون دليل معاملة (Tx Hash) تبقى «قيد المراجعة» ولا تُصنّف المحفظة كخطيرة تلقائياً."
                    : "Single reports without an on-chain Tx Hash remain «Pending Review» and do not mark a wallet as malicious."}
                </div>
                <div>
                  2.{" "}
                  {isAr
                    ? "إرفاق معرّف معاملة غير صحيح يخصم من مصداقية المُبلِّغ فوراً؛ وإذا هبطت تحت 40% يُصنّف كمزعج وتُجمّد بلاغاته."
                    : "Submitting fabricated Tx Hashes penalizes the reporter's score; below 40% flags the account and freezes its impact."}
                </div>
              </div>
            </div>

            <form
              onSubmit={handleSubmitDispute}
              style={{
                background: bgCard,
                backdropFilter: "blur(14px)",
                border: `1px solid ${borderCol}`,
                borderRadius: "18px",
                padding: "16px",
                display: "grid",
                gap: "10px",
              }}
            >
              <div style={{ fontWeight: 800, fontSize: "14px" }}>
                {isAr
                  ? "تقديم اعتراض ومراجعة (Dispute Appeal)"
                  : "Submit a Dispute / Review Appeal"}
              </div>
              <div style={{ fontSize: "12px", color: textSub }}>
                {isAr
                  ? "إذا أُبلغ عن محفظتك بالخطأ، قدّم طلب مراجعة وسيتم فحص سجل معاملاتك على السلسلة."
                  : "If your wallet was flagged in error, submit an appeal for on-chain verification."}
              </div>
              <input
                type="text"
                value={disputeTarget}
                onChange={(e) => setDisputeTarget(e.target.value)}
                placeholder={
                  isAr ? "عنوان المحفظة أو الرابط..." : "Wallet address or URL..."
                }
                style={{
                  width: "100%",
                  boxSizing: "border-box",
                  padding: "10px 12px",
                  borderRadius: "11px",
                  border: `1px solid ${borderCol}`,
                  background: bgInput,
                  color: textMain,
                  fontSize: "12.5px",
                }}
              />
              <textarea
                rows={2}
                value={disputeReason}
                onChange={(e) => setDisputeReason(e.target.value)}
                placeholder={
                  isAr
                    ? "وضح سبب الاعتراض وأي تفاصيل تثبت سلامة النشاط..."
                    : "Explain why this flag is inaccurate..."
                }
                style={{
                  width: "100%",
                  boxSizing: "border-box",
                  padding: "10px 12px",
                  borderRadius: "11px",
                  border: `1px solid ${borderCol}`,
                  background: bgInput,
                  color: textMain,
                  fontSize: "12.5px",
                }}
              />
              {disputeStatus && (
                <div style={{ fontSize: "12px", color: "#34d399" }}>
                  {disputeStatus}
                </div>
              )}
              <button
                type="submit"
                style={{
                  padding: "11px",
                  borderRadius: "11px",
                  border: `1px solid ${borderCol}`,
                  background: bgInput,
                  color: textMain,
                  fontWeight: 700,
                  fontSize: "12.5px",
                  cursor: "pointer",
                }}
              >
                {isAr ? "إرسال طلب المراجعة" : "Submit Appeal"}
              </button>
            </form>
          </section>
        )}

        {/* =========================================================
            TAB 5: SETTINGS, PRIVACY POLICY & TERMS
           ========================================================= */}
        {activeTab === "settings" && (
          <section style={{ display: "grid", gap: "12px" }}>
            <div
              style={{
                background: bgCard,
                backdropFilter: "blur(14px)",
                border: `1px solid ${borderCol}`,
                borderRadius: "18px",
                padding: "16px",
                display: "grid",
                gap: "12px",
              }}
            >
              <h2 style={{ margin: 0, fontSize: "15.5px", fontWeight: 900 }}>
                {isAr ? "الإعدادات والحوكمة" : "Settings & Governance"}
              </h2>
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                }}
              >
                <span style={{ fontSize: "13px", fontWeight: 600 }}>
                  {isAr ? "ميثاق الأمان وإخلاء المسؤولية" : "Safety Charter & Disclaimer"}
                </span>
                <button
                  type="button"
                  onClick={() => setShowConsentModal(true)}
                  style={{
                    padding: "7px 14px",
                    borderRadius: "10px",
                    border: "1px solid rgba(245, 158, 11, 0.4)",
                    background: "rgba(245, 158, 11, 0.14)",
                    color: "#fbbf24",
                    fontWeight: 800,
                    fontSize: "12px",
                    cursor: "pointer",
                  }}
                >
                  {isAr ? "مراجعة الإقرار" : "View Charter"}
                </button>
              </div>
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                }}
              >
                <span style={{ fontSize: "13px", fontWeight: 600 }}>
                  {isAr ? "مظهر التطبيق" : "Appearance Theme"}
                </span>
                <button
                  type="button"
                  onClick={() => setDarkMode((prev) => !prev)}
                  style={{
                    padding: "7px 14px",
                    borderRadius: "10px",
                    border: `1px solid ${borderCol}`,
                    background: bgInput,
                    color: textMain,
                    fontWeight: 700,
                    fontSize: "12px",
                    cursor: "pointer",
                  }}
                >
                  {darkMode
                    ? isAr
                      ? "☀️ الوضع النهاري"
                      : "☀️ Light Mode"
                    : isAr
                      ? "🌙 الوضع الليلي"
                      : "🌙 Dark Mode"}
                </button>
              </div>
            </div>

            {myProfile && (
              <div
                style={{
                  background: bgCard,
                  border: `1px solid ${borderCol}`,
                  borderRadius: "18px",
                  padding: "16px",
                  display: "grid",
                  gap: "6px",
                }}
              >
                <div style={{ fontWeight: 800, fontSize: "14px" }}>
                  {isAr ? "ملفك الأمني ومستوى المصداقية" : "Your Security & Credibility Profile"}
                </div>
                <div style={{ fontSize: "12.5px", color: textSub }}>
                  {isAr
                    ? `المُعرّف المُعمّى: ${myProfile.alias} • درجة المصداقية: ${myProfile.credibilityScore}% • الحد اليومي للبلاغات: ${myProfile.reportsToday ?? 0}/${myProfile.dailyLimit ?? 3}`
                    : `Anonymized Alias: ${myProfile.alias} • Score: ${myProfile.credibilityScore}% • Daily Quota: ${myProfile.reportsToday ?? 0}/${myProfile.dailyLimit ?? 3}`}
                </div>
              </div>
            )}

            <div
              style={{
                background: bgCard,
                border: `1px solid ${borderCol}`,
                borderRadius: "18px",
                padding: "16px",
                display: "grid",
                gap: "10px",
              }}
            >
              <div style={{ fontWeight: 800, fontSize: "14px" }}>
                {isAr
                  ? "الخصوصية، الشروط، ومعايير الأمان"
                  : "Privacy Policy, Terms & Safety Standards"}
              </div>
              <div
                style={{
                  border: `1px solid ${borderCol}`,
                  borderRadius: "12px",
                  overflow: "hidden",
                }}
              >
                <button
                  type="button"
                  onClick={() =>
                    setOpenLegalDoc(openLegalDoc === "privacy" ? null : "privacy")
                  }
                  style={{
                    width: "100%",
                    padding: "12px",
                    background: bgInput,
                    border: "none",
                    color: textMain,
                    fontWeight: 700,
                    fontSize: "12.5px",
                    textAlign: isAr ? "right" : "left",
                    cursor: "pointer",
                  }}
                >
                  {isAr
                    ? "🔒 سياسة الخصوصية وحماية البيانات (Privacy Policy)"
                    : "🔒 Privacy Policy & Data Protection"}
                </button>
                {openLegalDoc === "privacy" && (
                  <div
                    style={{
                      padding: "12px",
                      fontSize: "12px",
                      lineHeight: 1.65,
                      color: textSub,
                    }}
                  >
                    {isAr
                      ? "1. عدم جمع المفاتيح السرية: لا يطلب TrustMesh ولا يخزن مطلقاً عبارة المرور (24 كلمة) أو أي مفاتيح خاصة.\n2. تعمية هوية المُبلِّغين: يتم تحويل معرّف حساب Pi إلى تجزئة مشفرة (SHA-256) لمنع التكرار، ولا يُعرض اسم المستخدم الحقيقي للعامة أبداً.\n3. التحكم بالبيانات: يحق لكل رائد سحب وحذف بلاغاته في أي وقت من سجل البلاغات."
                      : "1. Zero Secret Collection: TrustMesh never asks for or stores your 24-word passphrase or private keys.\n2. Reporter Anonymization: Pi user IDs are cryptographically hashed (SHA-256) for anti-spam protection; real usernames are never exposed publicly.\n3. Data Control: Pioneers may withdraw and delete their own reports at any time."}
                  </div>
                )}
              </div>

              <div
                style={{
                  border: `1px solid ${borderCol}`,
                  borderRadius: "12px",
                  overflow: "hidden",
                }}
              >
                <button
                  type="button"
                  onClick={() =>
                    setOpenLegalDoc(openLegalDoc === "terms" ? null : "terms")
                  }
                  style={{
                    width: "100%",
                    padding: "12px",
                    background: bgInput,
                    border: "none",
                    color: textMain,
                    fontWeight: 700,
                    fontSize: "12.5px",
                    textAlign: isAr ? "right" : "left",
                    cursor: "pointer",
                  }}
                >
                  {isAr
                    ? "⚖️ شروط الاستخدام وإخلاء المسؤولية (Terms of Use)"
                    : "⚖️ Terms of Use & Community Disclaimer"}
                </button>
                {openLegalDoc === "terms" && (
                  <div
                    style={{
                      padding: "12px",
                      fontSize: "12px",
                      lineHeight: 1.65,
                      color: textSub,
                    }}
                  >
                    {isAr
                      ? "يوفر TrustMesh مؤشرات تحليلية استرشادية تعتمد على بيانات البلوكشين العامة وبلاغات المجتمع الموثقة. يُحظر استخدام المنصة لنشر بيانات شخصية (Doxxing) أو بلاغات كيدية، ويخضع كل حساب لنظام تقييم المصداقية الآلي."
                      : "TrustMesh provides advisory risk intelligence derived from public blockchain records and verified community reports. Doxxing, personal PII disclosure, and malicious false reporting are strictly prohibited and subject to automated credibility restrictions."}
                  </div>
                )}
              </div>
            </div>
          </section>
        )}
      </main>

      {/* Evidence Image Lightbox Modal */}
      {previewImageModal && (
        <div
          onClick={() => setPreviewImageModal(null)}
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 50,
            background: "rgba(0,0,0,0.84)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: "16px",
          }}
        >
          <img
            src={previewImageModal}
            alt="Evidence"
            style={{
              maxWidth: "100%",
              maxHeight: "85vh",
              borderRadius: "14px",
              border: "1px solid rgba(255,255,255,0.2)",
            }}
          />
        </div>
      )}

      {/* Glass Bottom Navigation Bar (5 Tabs) */}
      <nav
        style={{
          position: "fixed",
          bottom: 0,
          left: 0,
          right: 0,
          zIndex: 40,
          background: darkMode
            ? "rgba(9, 13, 26, 0.92)"
            : "rgba(255, 255, 255, 0.95)",
          backdropFilter: "blur(16px)",
          borderTop: `1px solid ${borderCol}`,
          padding: "8px 6px",
        }}
      >
        <div
          style={{
            maxWidth: "720px",
            margin: "0 auto",
            display: "grid",
            gridTemplateColumns: "repeat(5, 1fr)",
            gap: "4px",
          }}
        >
          {(
            [
              { id: "scan", icon: "🛡️", ar: "الفحص", en: "Scan" },
              { id: "apps", icon: "🌐", ar: "التطبيقات", en: "Apps" },
              { id: "reports", icon: "📋", ar: "البلاغات", en: "Reports" },
              { id: "trust", icon: "⚖️", ar: "المصداقية", en: "Trust" },
              { id: "settings", icon: "⚙️", ar: "الإعدادات", en: "Settings" },
            ] as const
          ).map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                style={{
                  border: "none",
                  background: active
                    ? "linear-gradient(135deg, rgba(245, 158, 11, 0.2), rgba(124, 58, 237, 0.18))"
                    : "transparent",
                  color: active ? "#fbbf24" : textSub,
                  borderRadius: "12px",
                  padding: "6px 3px",
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  gap: "2px",
                  cursor: "pointer",
                  fontWeight: active ? 800 : 600,
                  fontSize: "10.5px",
                }}
              >
                <span style={{ fontSize: "16px" }}>{tab.icon}</span>
                <span>{isAr ? tab.ar : tab.en}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
