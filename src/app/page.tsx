"use client";

import React, { useCallback, useEffect, useState } from "react";
import { PiAuthGate } from "@/components/PiAuthGate";
import type {
  MemoAlertItem,
  PiAuthenticatedUser,
  ThreatScanResult,
} from "@/types/security";

type LanguageCode = "ar" | "en";
type ActiveTab = "scanner" | "memos" | "reports";

interface ScanApiResponse extends ThreatScanResult {
  chain?: {
    isValidWallet: boolean;
    isMuxedWallet?: boolean;
    existsOnChain: boolean;
    horizonReachable: boolean;
    rpcReachable: boolean;
    horizonEndpointUsed: string | null;
    rpcEndpointUsed: string | null;
    lastModifiedLedger?: number;
    homeDomain?: string;
    suspiciousMemosCount: number;
    recentTxCount: number;
  } | null;
  error?: string;
}

interface PublicReportItem {
  reportId: string;
  targetType: "wallet" | "url";
  suspectWalletOrUrl: string;
  incidentDate: string;
  txHash?: string;
  summary: string;
  reporterUsername: string;
  verifiedIdentity: boolean;
  createdAt: string;
}

interface RegistrySummaryItem {
  target: string;
  targetType: "wallet" | "url";
  reportersCount: number;
  safetyScore: number;
  reason: string;
  lastUpdated: string;
}

interface ReportsGetResponse {
  reports: PublicReportItem[];
  count: number;
  registrySummary: RegistrySummaryItem[];
  storageMode: "persistent-upstash" | "memory-fallback";
}

export default function TrustMeshPage() {
  const [lang, setLang] = useState<LanguageCode>("ar");
  const [darkMode, setDarkMode] = useState<boolean>(true);
  const [activeTab, setActiveTab] = useState<ActiveTab>("scanner");

  const [user, setUser] = useState<PiAuthenticatedUser | null>(null);
  const [isExternalBrowser, setIsExternalBrowser] = useState<boolean>(false);

  // Scanner state
  const [scanTarget, setScanTarget] = useState<string>("");
  const [scanMemo, setScanMemo] = useState<string>("");
  const [scanLoading, setScanLoading] = useState<boolean>(false);
  const [scanError, setScanError] = useState<string | null>(null);
  const [scanResult, setScanResult] = useState<ScanApiResponse | null>(null);

  // Memo Guard state
  const [memoWallet, setMemoWallet] = useState<string>("");
  const [memoLoading, setMemoLoading] = useState<boolean>(false);
  const [memoError, setMemoError] = useState<string | null>(null);
  const [memoAlerts, setMemoAlerts] = useState<MemoAlertItem[]>([]);
  const [memoFetchedOnce, setMemoFetchedOnce] = useState<boolean>(false);

  // Reports & Registry state
  const [reports, setReports] = useState<PublicReportItem[]>([]);
  const [registrySummary, setRegistrySummary] = useState<RegistrySummaryItem[]>([]);
  const [storageMode, setStorageMode] = useState<"persistent-upstash" | "memory-fallback">(
    "persistent-upstash"
  );
  const [reportsLoading, setReportsLoading] = useState<boolean>(false);

  // New Report Form state
  const [reportTargetType, setReportTargetType] = useState<"wallet" | "url">("wallet");
  const [reportSuspect, setReportSuspect] = useState<string>("");
  const [reportDate, setReportDate] = useState<string>(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [reportTxHash, setReportTxHash] = useState<string>("");
  const [reportSummary, setReportSummary] = useState<string>("");
  const [reportSubmitting, setReportSubmitting] = useState<boolean>(false);
  const [reportFeedback, setReportFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const isAr = lang === "ar";

  useEffect(() => {
    document.documentElement.lang = isAr ? "ar" : "en";
    document.documentElement.dir = isAr ? "rtl" : "ltr";
  }, [isAr]);

  const handleUnauthorizedSession = useCallback(() => {
    setUser(null);
    setScanResult(null);
    setMemoAlerts([]);
    setScanError(
      isAr
        ? "انتهت صلاحية جلسة Pi أو لم يتم التحقق منها. أعد تسجيل الدخول عبر Pi Browser."
        : "Pi session expired or unverified. Please sign in again via Pi Browser."
    );
  }, [isAr]);

  const loadReportsAndRegistry = useCallback(async () => {
    setReportsLoading(true);
    try {
      const res = await fetch("/api/reports", { cache: "no-store" });
      if (res.ok) {
        const data = (await res.json()) as ReportsGetResponse;
        setReports(Array.isArray(data.reports) ? data.reports : []);
        setRegistrySummary(
          Array.isArray(data.registrySummary) ? data.registrySummary : []
        );
        if (data.storageMode) {
          setStorageMode(data.storageMode);
        }
      }
    } catch {
      // تجاهل خطأ الشبكة المؤقت
    } finally {
      setReportsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (user?.accessToken) {
      void loadReportsAndRegistry();
    }
  }, [user, loadReportsAndRegistry]);

  const handleRunScan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user?.accessToken) {
      handleUnauthorizedSession();
      return;
    }

    const cleanTarget = scanTarget.trim();
    const cleanMemo = scanMemo.trim();
    if (!cleanTarget && !cleanMemo) {
      setScanError(
        isAr
          ? "أدخل عنوان محفظة Pi أو رابط موقع أو نص Memo للفحص."
          : "Enter a Pi wallet address, website URL, or Memo text to scan."
      );
      return;
    }

    setScanLoading(true);
    setScanError(null);
    setScanResult(null);

    try {
      const res = await fetch("/api/scan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          target: cleanTarget,
          memo: cleanMemo,
          isAr,
          authToken: user.accessToken,
        }),
      });

      if (res.status === 401) {
        handleUnauthorizedSession();
        return;
      }

      const data = (await res.json()) as ScanApiResponse;
      if (!res.ok) {
        setScanError(
          data.error ||
            (isAr ? "تعذر إتمام الفحص حالياً." : "Unable to complete scan right now.")
        );
        return;
      }

      setScanResult(data);
    } catch {
      setScanError(
        isAr
          ? "حدث خطأ في الاتصال بالخادم أثناء الفحص."
          : "Network error occurred while running scan."
      );
    } finally {
      setScanLoading(false);
    }
  };

  const handleFetchMemos = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user?.accessToken) {
      handleUnauthorizedSession();
      return;
    }

    const cleanWallet = memoWallet.trim();
    if (!cleanWallet) {
      setMemoError(
        isAr
          ? "أدخل عنوان محفظة Pi العام (G... أو M...) لفحص المعاملات الواردة."
          : "Enter a Pi public wallet address (G... or M...) to inspect incoming Memos."
      );
      return;
    }

    setMemoLoading(true);
    setMemoError(null);
    setMemoFetchedOnce(false);

    try {
      const params = new URLSearchParams({
        wallet: cleanWallet,
        lang: isAr ? "ar" : "en",
      });
      const res = await fetch(`/api/memo-guard?${params.toString()}`, {
        method: "GET",
        headers: {
          Authorization: `Bearer ${user.accessToken}`,
        },
        cache: "no-store",
      });

      if (res.status === 401) {
        handleUnauthorizedSession();
        return;
      }

      const data = (await res.json()) as {
        alerts?: MemoAlertItem[];
        error?: string;
      };

      if (!res.ok) {
        setMemoError(
          data.error ||
            (isAr
              ? "تعذر قراءة معاملات المحفظة من شبكة Pi."
              : "Failed to read wallet transactions from Pi Network.")
        );
        setMemoAlerts([]);
        return;
      }

      setMemoAlerts(Array.isArray(data.alerts) ? data.alerts : []);
      setMemoFetchedOnce(true);
    } catch {
      setMemoError(
        isAr
          ? "تعذر الاتصال بخادم مراقبة Memos."
          : "Failed to connect to Memo Guard endpoint."
      );
    } finally {
      setMemoLoading(false);
    }
  };

  const handleSubmitReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user?.accessToken) {
      handleUnauthorizedSession();
      return;
    }

    const cleanSuspect = reportSuspect.trim();
    const cleanSummary = reportSummary.trim();

    if (!cleanSuspect || !cleanSummary) {
      setReportFeedback({
        type: "error",
        text: isAr
          ? "يرجى إدخال المحفظة أو الرابط المشبوه ووصف الواقعة."
          : "Please enter the suspect wallet/URL and incident description.",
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
          suspectWalletOrUrl: cleanSuspect,
          incidentDate: reportDate,
          txHash: reportTxHash.trim() || undefined,
          summary: cleanSummary,
          authToken: user.accessToken,
        }),
      });

      if (res.status === 401) {
        handleUnauthorizedSession();
        return;
      }

      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        storageMode?: "persistent-upstash" | "memory-fallback";
      };

      if (!res.ok) {
        setReportFeedback({
          type: "error",
          text:
            res.status === 409
              ? isAr
                ? "تم رفض التكرار: حسابك الموثّق أبلغ عن هذا الهدف مسبقاً."
                : "Duplicate blocked: your verified Pi account already reported this target."
              : data.error ||
                (isAr ? "تعذر تسجيل البلاغ." : "Unable to submit report."),
        });
        return;
      }

      if (data.storageMode) {
        setStorageMode(data.storageMode);
      }

      setReportSuspect("");
      setReportTxHash("");
      setReportSummary("");
      setReportFeedback({
        type: "success",
        text: isAr
          ? "تم توثيق البلاغ وحفظه في السجل الرسمي بنجاح."
          : "Report verified and recorded in the official registry.",
      });

      await loadReportsAndRegistry();
    } catch {
      setReportFeedback({
        type: "error",
        text: isAr
          ? "حدث خطأ أثناء إرسال البلاغ."
          : "Network error while submitting report.",
      });
    } finally {
      setReportSubmitting(false);
    }
  };

  const bgMain = darkMode ? "#060b14" : "#f1f5f9";
  const bgCard = darkMode ? "#0f172a" : "#ffffff";
  const bgSubCard = darkMode ? "#1e293b" : "#f8fafc";
  const textPrimary = darkMode ? "#f8fafc" : "#0f172a";
  const textSecondary = darkMode ? "#94a3b8" : "#475569";
  const borderCol = darkMode ? "rgba(148,163,184,0.18)" : "rgba(15,23,42,0.12)";

  const isAuthenticated = Boolean(user && user.uid && user.accessToken);

  return (
    <div
      style={{
        minHeight: "100vh",
        background: bgMain,
        color: textPrimary,
        fontFamily:
          "system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
        paddingBottom: "48px",
      }}
    >
      {/* Top Navigation Bar */}
      <header
        style={{
          position: "sticky",
          top: 0,
          zIndex: 30,
          background: darkMode ? "rgba(6, 11, 20, 0.9)" : "rgba(255, 255, 255, 0.92)",
          backdropFilter: "blur(10px)",
          borderBottom: `1px solid ${borderCol}`,
          padding: "12px 16px",
        }}
      >
        <div
          style={{
            maxWidth: "860px",
            margin: "0 auto",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: "12px",
            flexWrap: "wrap",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
            <div
              style={{
                width: "36px",
                height: "36px",
                borderRadius: "10px",
                background: "linear-gradient(135deg, #f59e0b, #7c3aed)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontWeight: 900,
                color: "#fff",
                fontSize: "16px",
              }}
            >
              TM
            </div>
            <div>
              <div style={{ fontWeight: 800, fontSize: "16px", letterSpacing: "0.2px" }}>
                TrustMesh
              </div>
              <div style={{ fontSize: "11px", color: textSecondary }}>
                {isAr
                  ? "درع أمان معاملات Pi — بدون عبارة مرور"
                  : "Zero-Passphrase Pi Security Shield"}
              </div>
            </div>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
            <button
              type="button"
              onClick={() => setLang(isAr ? "en" : "ar")}
              style={{
                padding: "7px 12px",
                borderRadius: "9px",
                border: `1px solid ${borderCol}`,
                background: bgSubCard,
                color: textPrimary,
                fontWeight: 700,
                fontSize: "12px",
                cursor: "pointer",
              }}
            >
              {isAr ? "English" : "العربية"}
            </button>
            <button
              type="button"
              onClick={() => setDarkMode((prev) => !prev)}
              aria-label="Toggle Theme"
              style={{
                padding: "7px 12px",
                borderRadius: "9px",
                border: `1px solid ${borderCol}`,
                background: bgSubCard,
                color: textPrimary,
                fontWeight: 700,
                fontSize: "12px",
                cursor: "pointer",
              }}
            >
              {darkMode ? (isAr ? "نهاري" : "Light") : isAr ? "ليلي" : "Dark"}
            </button>
          </div>
        </div>
      </header>

      <main
        style={{
          maxWidth: "860px",
          margin: "0 auto",
          padding: "18px 16px",
          display: "grid",
          gap: "16px",
        }}
      >
        {/* Zero-Passphrase Security Guarantee Banner */}
        <div
          style={{
            borderRadius: "14px",
            padding: "12px 14px",
            background: darkMode ? "rgba(16, 185, 129, 0.1)" : "#ecfdf5",
            border: "1px solid rgba(16, 185, 129, 0.35)",
            fontSize: "13px",
            lineHeight: 1.6,
            color: darkMode ? "#a7f3d0" : "#065f46",
            fontWeight: 600,
          }}
        >
          {isAr
            ? "🛡️ قاعدة الأمان الصارمة: TrustMesh يعمل حصرياً داخل متصفح Pi الرسمي ولا يطلب أبداً عبارة المرور (24 كلمة) أو أي مفتاح خاص."
            : "🛡️ Strict Security Rule: TrustMesh runs exclusively inside official Pi Browser and NEVER asks for your 24-word passphrase or private keys."}
        </div>

        {/* Official Pi Browser Exclusive Authentication Gate */}
        <PiAuthGate
          user={user}
          onUserChange={(verifiedUser) => {
            setUser(verifiedUser);
            if (!verifiedUser) {
              setScanResult(null);
              setMemoAlerts([]);
            }
          }}
          onSdkEnvironmentChange={(isPiBrowser) =>
            setIsExternalBrowser(!isPiBrowser)
          }
          lang={lang}
          theme={darkMode ? "dark" : "light"}
        />

        {/* Locked Notice when not yet signed in inside Pi Browser */}
        {!isExternalBrowser && !isAuthenticated && (
          <div
            style={{
              borderRadius: "16px",
              padding: "20px",
              background: bgCard,
              border: `1px solid ${borderCol}`,
              textAlign: "center",
              display: "grid",
              gap: "8px",
            }}
          >
            <div style={{ fontWeight: 800, fontSize: "15px" }}>
              {isAr
                ? "🔒 أدوات الفحص وسجل البلاغات مقفولة لحين تسجيل الدخول الرسمي"
                : "🔒 Scanner, Memo Guard & Registry are locked until Pi Sign-In"}
            </div>
            <div style={{ fontSize: "13px", color: textSecondary, lineHeight: 1.6 }}>
              {isAr
                ? "اضغط على زر «تسجيل الدخول عبر Pi» بالأعلى للتحقق من هويتك وتفعيل الفحص الحي على شبكة Pi."
                : "Tap «Sign in with Pi» above to verify your Pioneer identity and unlock live Pi Network checks."}
            </div>
          </div>
        )}

        {/* Full Authenticated Application Workspace */}
        {!isExternalBrowser && isAuthenticated && (
          <>
            {/* Status Bar */}
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                flexWrap: "wrap",
                gap: "8px",
                padding: "10px 14px",
                borderRadius: "12px",
                background: bgCard,
                border: `1px solid ${borderCol}`,
                fontSize: "12px",
              }}
            >
              <span style={{ color: textSecondary, fontWeight: 600 }}>
                {isAr
                  ? `السجل الموثق: ${registrySummary.length} هدف مرصود • ${reports.length} بلاغ معتمد`
                  : `Verified Registry: ${registrySummary.length} target(s) • ${reports.length} verified report(s)`}
              </span>
              <span
                style={{
                  padding: "3px 9px",
                  borderRadius: "999px",
                  fontWeight: 700,
                  fontSize: "11px",
                  background:
                    storageMode === "persistent-upstash"
                      ? "rgba(16,185,129,0.16)"
                      : "rgba(245,158,11,0.16)",
                  color:
                    storageMode === "persistent-upstash" ? "#10b981" : "#f59e0b",
                }}
              >
                {storageMode === "persistent-upstash"
                  ? isAr
                    ? "تخزين دائم حي (Redis)"
                    : "Live Persistent Store"
                  : isAr
                    ? "وضع ذاكرة مؤقتة"
                    : "Memory Fallback"}
              </span>
            </div>

            {/* Navigation Tabs */}
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(3, 1fr)",
                gap: "8px",
                background: bgCard,
                padding: "6px",
                borderRadius: "14px",
                border: `1px solid ${borderCol}`,
              }}
            >
              <button
                type="button"
                onClick={() => setActiveTab("scanner")}
                style={{
                  padding: "10px 8px",
                  borderRadius: "10px",
                  border: "none",
                  cursor: "pointer",
                  fontWeight: 800,
                  fontSize: "13px",
                  background:
                    activeTab === "scanner"
                      ? "linear-gradient(135deg, #f59e0b, #d97706)"
                      : "transparent",
                  color: activeTab === "scanner" ? "#111827" : textSecondary,
                }}
              >
                {isAr ? "فحص المعاملة" : "Tx Scanner"}
              </button>

              <button
                type="button"
                onClick={() => setActiveTab("memos")}
                style={{
                  padding: "10px 8px",
                  borderRadius: "10px",
                  border: "none",
                  cursor: "pointer",
                  fontWeight: 800,
                  fontSize: "13px",
                  background:
                    activeTab === "memos"
                      ? "linear-gradient(135deg, #f59e0b, #d97706)"
                      : "transparent",
                  color: activeTab === "memos" ? "#111827" : textSecondary,
                }}
              >
                {isAr ? "مراقب Memos" : "Memo Guard"}
              </button>

              <button
                type="button"
                onClick={() => setActiveTab("reports")}
                style={{
                  padding: "10px 8px",
                  borderRadius: "10px",
                  border: "none",
                  cursor: "pointer",
                  fontWeight: 800,
                  fontSize: "13px",
                  background:
                    activeTab === "reports"
                      ? "linear-gradient(135deg, #f59e0b, #d97706)"
                      : "transparent",
                  color: activeTab === "reports" ? "#111827" : textSecondary,
                }}
              >
                {isAr ? "السجل والبلاغات" : "Reports & Registry"}
              </button>
            </div>

            {/* TAB 1: TRANSACTION & LINK SCANNER */}
            {activeTab === "scanner" && (
              <section
                style={{
                  background: bgCard,
                  border: `1px solid ${borderCol}`,
                  borderRadius: "16px",
                  padding: "18px",
                  display: "grid",
                  gap: "14px",
                }}
              >
                <div>
                  <h2 style={{ margin: 0, fontSize: "17px", fontWeight: 800 }}>
                    {isAr
                      ? "فحص محفظة أو رابط أو Memo قبل الإرسال"
                      : "Pre-Transaction Wallet, Link & Memo Shield"}
                  </h2>
                  <p
                    style={{
                      margin: "4px 0 0",
                      fontSize: "13px",
                      color: textSecondary,
                      lineHeight: 1.6,
                    }}
                  >
                    {isAr
                      ? "يطابق الهدف مع سجل البلاغات الموثق ويفحص نشاط الحساب مباشرة على شبكة Pi Mainnet."
                      : "Checks target against the verified flagged registry and inspects live activity on Pi Mainnet."}
                  </p>
                </div>

                <form onSubmit={handleRunScan} style={{ display: "grid", gap: "12px" }}>
                  <div style={{ display: "grid", gap: "6px" }}>
                    <label style={{ fontSize: "12px", fontWeight: 700 }}>
                      {isAr
                        ? "عنوان محفظة Pi (G... أو M...) أو رابط الموقع"
                        : "Pi Wallet Address (G... / M...) or Website URL"}
                    </label>
                    <input
                      type="text"
                      value={scanTarget}
                      onChange={(e) => setScanTarget(e.target.value)}
                      placeholder={
                        isAr
                          ? "مثال: G... أو https://example.com"
                          : "e.g. G... or https://example.com"
                      }
                      style={{
                        width: "100%",
                        boxSizing: "border-box",
                        padding: "11px 12px",
                        borderRadius: "10px",
                        border: `1px solid ${borderCol}`,
                        background: bgSubCard,
                        color: textPrimary,
                        fontSize: "13px",
                      }}
                    />
                  </div>

                  <div style={{ display: "grid", gap: "6px" }}>
                    <label style={{ fontSize: "12px", fontWeight: 700 }}>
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
                          ? "الصق نص الـ Memo المرفق بالمعاملة لفحصه..."
                          : "Paste attached transaction Memo to analyze..."
                      }
                      style={{
                        width: "100%",
                        boxSizing: "border-box",
                        padding: "11px 12px",
                        borderRadius: "10px",
                        border: `1px solid ${borderCol}`,
                        background: bgSubCard,
                        color: textPrimary,
                        fontSize: "13px",
                      }}
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={scanLoading}
                    style={{
                      padding: "12px 16px",
                      borderRadius: "12px",
                      border: "none",
                      background: "linear-gradient(135deg, #f59e0b, #d97706)",
                      color: "#111827",
                      fontWeight: 800,
                      fontSize: "14px",
                      cursor: scanLoading ? "wait" : "pointer",
                      opacity: scanLoading ? 0.75 : 1,
                    }}
                  >
                    {scanLoading
                      ? isAr
                        ? "جاري الفحص الحي على شبكة Pi..."
                        : "Scanning live on Pi Network..."
                      : isAr
                        ? "بدء الفحص الأمني الشامل"
                        : "Run Comprehensive Security Scan"}
                  </button>
                </form>

                {scanError && (
                  <div
                    style={{
                      padding: "12px",
                      borderRadius: "10px",
                      background: "rgba(239, 68, 68, 0.14)",
                      border: "1px solid rgba(239, 68, 68, 0.35)",
                      color: "#fca5a5",
                      fontSize: "13px",
                    }}
                  >
                    {scanError}
                  </div>
                )}

                {scanResult && (
                  <div
                    style={{
                      borderRadius: "14px",
                      padding: "16px",
                      background: bgSubCard,
                      border: `1px solid ${
                        scanResult.riskLevel === "malicious"
                          ? "rgba(239,68,68,0.5)"
                          : scanResult.riskLevel === "suspicious"
                            ? "rgba(245,158,11,0.5)"
                            : "rgba(16,185,129,0.5)"
                      }`,
                      display: "grid",
                      gap: "12px",
                    }}
                  >
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        flexWrap: "wrap",
                        gap: "8px",
                      }}
                    >
                      <span
                        style={{
                          padding: "5px 12px",
                          borderRadius: "999px",
                          fontWeight: 800,
                          fontSize: "13px",
                          background:
                            scanResult.riskLevel === "malicious"
                              ? "rgba(239,68,68,0.2)"
                              : scanResult.riskLevel === "suspicious"
                                ? "rgba(245,158,11,0.2)"
                                : "rgba(16,185,129,0.2)",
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
                            ? "⛔ خطر مرتفع / محظور"
                            : "⛔ High Risk / Malicious"
                          : scanResult.riskLevel === "suspicious"
                            ? isAr
                              ? "⚠️ مشبوه — توخَّ الحذر"
                              : "⚠️ Suspicious — Proceed with Caution"
                            : isAr
                              ? "✅ آمن مبدئياً (لا توجد بلاغات)"
                              : "✅ Clean / No Flags Found"}
                      </span>

                      <span style={{ fontWeight: 800, fontSize: "14px" }}>
                        {isAr
                          ? `مؤشر الأمان: ${scanResult.safetyScore ?? 100 - scanResult.score}%`
                          : `Safety Score: ${scanResult.safetyScore ?? 100 - scanResult.score}%`}
                      </span>
                    </div>

                    <div style={{ display: "grid", gap: "6px" }}>
                      <div style={{ fontSize: "12px", fontWeight: 800, color: textSecondary }}>
                        {isAr ? "تفاصيل التحليل الفني والسجل:" : "Technical & Registry Findings:"}
                      </div>
                      <ul
                        style={{
                          margin: 0,
                          paddingInlineStart: "18px",
                          display: "grid",
                          gap: "5px",
                          fontSize: "13px",
                          lineHeight: 1.6,
                        }}
                      >
                        {scanResult.reasons.map((reason, idx) => (
                          <li key={idx}>{reason}</li>
                        ))}
                      </ul>
                    </div>

                    {scanResult.chain && (
                      <div
                        style={{
                          paddingTop: "10px",
                          borderTop: `1px solid ${borderCol}`,
                          display: "flex",
                          flexWrap: "wrap",
                          gap: "10px",
                          fontSize: "11px",
                          color: textSecondary,
                        }}
                      >
                        <span>
                          Horizon:{" "}
                          {scanResult.chain.horizonReachable
                            ? isAr
                              ? "متصل"
                              : "Connected"
                            : isAr
                              ? "غير متاح"
                              : "Offline"}
                        </span>
                        <span>•</span>
                        <span>
                          {isAr ? "الحالة على السلسلة:" : "On-Chain Status:"}{" "}
                          {scanResult.chain.existsOnChain
                            ? isAr
                              ? "مُفعّلة"
                              : "Active"
                            : isAr
                              ? "غير مُفعّلة"
                              : "Unfunded"}
                        </span>
                        <span>•</span>
                        <span>
                          {isAr ? "آخر معاملات مفحوصة:" : "Recent Tx Checked:"}{" "}
                          {scanResult.chain.recentTxCount}
                        </span>
                      </div>
                    )}
                  </div>
                )}
              </section>
            )}

            {/* TAB 2: LIVE MEMO GUARD */}
            {activeTab === "memos" && (
              <section
                style={{
                  background: bgCard,
                  border: `1px solid ${borderCol}`,
                  borderRadius: "16px",
                  padding: "18px",
                  display: "grid",
                  gap: "14px",
                }}
              >
                <div>
                  <h2 style={{ margin: 0, fontSize: "17px", fontWeight: 800 }}>
                    {isAr
                      ? "مراقب رسائل المعاملات الواردة (Memo Guard)"
                      : "Incoming Transaction Memo Guard"}
                  </h2>
                  <p
                    style={{
                      margin: "4px 0 0",
                      fontSize: "13px",
                      color: textSecondary,
                      lineHeight: 1.6,
                    }}
                  >
                    {isAr
                      ? "يكشف الروابط الاحتيالية ورسائل التوزيع الوهمي (Airdrop Scams) المرفقة بالتحويلات الصغيرة الواردة لمحفظتك."
                      : "Detects phishing links and fake airdrop lures attached to incoming dust transactions on your wallet."}
                  </p>
                </div>

                <form onSubmit={handleFetchMemos} style={{ display: "grid", gap: "10px" }}>
                  <input
                    type="text"
                    value={memoWallet}
                    onChange={(e) => setMemoWallet(e.target.value)}
                    placeholder={
                      isAr
                        ? "أدخل عنوان محفظتك العام (يبدأ بـ G أو M)..."
                        : "Enter your public Pi wallet address (G... or M...)..."
                    }
                    style={{
                      width: "100%",
                      boxSizing: "border-box",
                      padding: "11px 12px",
                      borderRadius: "10px",
                      border: `1px solid ${borderCol}`,
                      background: bgSubCard,
                      color: textPrimary,
                      fontSize: "13px",
                    }}
                  />
                  <button
                    type="submit"
                    disabled={memoLoading}
                    style={{
                      padding: "12px 16px",
                      borderRadius: "12px",
                      border: "none",
                      background: "linear-gradient(135deg, #f59e0b, #d97706)",
                      color: "#111827",
                      fontWeight: 800,
                      fontSize: "14px",
                      cursor: memoLoading ? "wait" : "pointer",
                    }}
                  >
                    {memoLoading
                      ? isAr
                        ? "جاري فحص سجل Memos..."
                        : "Inspecting Memo History..."
                      : isAr
                        ? "فحص المعاملات والرسائل الواردة"
                        : "Inspect Incoming Memos"}
                  </button>
                </form>

                {memoError && (
                  <div
                    style={{
                      padding: "12px",
                      borderRadius: "10px",
                      background: "rgba(239, 68, 68, 0.14)",
                      border: "1px solid rgba(239, 68, 68, 0.35)",
                      color: "#fca5a5",
                      fontSize: "13px",
                    }}
                  >
                    {memoError}
                  </div>
                )}

                {memoFetchedOnce && memoAlerts.length === 0 && !memoError && (
                  <div
                    style={{
                      padding: "14px",
                      borderRadius: "12px",
                      background: bgSubCard,
                      fontSize: "13px",
                      color: textSecondary,
                    }}
                  >
                    {isAr
                      ? "لا توجد معاملات حديثة مسجلة لهذا العنوان على شبكة Pi."
                      : "No recent transactions found for this address on Pi Network."}
                  </div>
                )}

                {memoAlerts.length > 0 && (
                  <div style={{ display: "grid", gap: "10px" }}>
                    {memoAlerts.map((item) => (
                      <div
                        key={item.txId}
                        style={{
                          padding: "12px",
                          borderRadius: "12px",
                          background: bgSubCard,
                          border: `1px solid ${
                            item.suspiciousReason
                              ? "rgba(239,68,68,0.5)"
                              : borderCol
                          }`,
                          display: "grid",
                          gap: "6px",
                          fontSize: "12px",
                        }}
                      >
                        <div
                          style={{
                            display: "flex",
                            justifyContent: "space-between",
                            gap: "8px",
                            flexWrap: "wrap",
                          }}
                        >
                          <span style={{ fontWeight: 800 }}>{item.amount}</span>
                          <span style={{ color: textSecondary }}>
                            {new Date(item.createdAt).toLocaleString()}
                          </span>
                        </div>
                        <div style={{ color: textSecondary, wordBreak: "break-all" }}>
                          {isAr ? "من:" : "From:"} {item.fromAccount}
                        </div>
                        <div>
                          <strong>Memo:</strong>{" "}
                          {item.memo ? (
                            <span style={{ wordBreak: "break-word" }}>{item.memo}</span>
                          ) : (
                            <span style={{ color: textSecondary }}>
                              {isAr ? "(بدون نص)" : "(empty)"}
                            </span>
                          )}
                        </div>
                        {item.suspiciousReason && (
                          <div
                            style={{
                              padding: "6px 10px",
                              borderRadius: "8px",
                              background: "rgba(239,68,68,0.16)",
                              color: "#f87171",
                              fontWeight: 700,
                            }}
                          >
                            ⚠️ {item.suspiciousReason}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </section>
            )}

            {/* TAB 3: VERIFIED REPORTS & REGISTRY */}
            {activeTab === "reports" && (
              <div style={{ display: "grid", gap: "16px" }}>
                {/* Submit New Verified Report */}
                <section
                  style={{
                    background: bgCard,
                    border: `1px solid ${borderCol}`,
                    borderRadius: "16px",
                    padding: "18px",
                    display: "grid",
                    gap: "12px",
                  }}
                >
                  <div>
                    <h2 style={{ margin: 0, fontSize: "17px", fontWeight: 800 }}>
                      {isAr
                        ? "تقديم بلاغ احتيال موثّق بهويتك"
                        : "Submit Identity-Verified Scam Report"}
                    </h2>
                    <p
                      style={{
                        margin: "4px 0 0",
                        fontSize: "13px",
                        color: textSecondary,
                        lineHeight: 1.6,
                      }}
                    >
                      {isAr
                        ? `يُسجّل البلاغ باسمك الموثق (@${user?.username ?? ""})، ويُسمح ببلاغ واحد فقط لكل حساب على نفس الهدف لمنع التلاعب.`
                        : `Submitted under your verified identity (@${user?.username ?? ""}). Strict 1-report-per-Pioneer limit per target prevents abuse.`}
                    </p>
                  </div>

                  <form onSubmit={handleSubmitReport} style={{ display: "grid", gap: "10px" }}>
                    <div style={{ display: "flex", gap: "8px" }}>
                      <button
                        type="button"
                        onClick={() => setReportTargetType("wallet")}
                        style={{
                          flex: 1,
                          padding: "9px",
                          borderRadius: "10px",
                          border: `1px solid ${borderCol}`,
                          background:
                            reportTargetType === "wallet"
                              ? "rgba(245,158,11,0.2)"
                              : bgSubCard,
                          color: textPrimary,
                          fontWeight: 700,
                          fontSize: "12px",
                          cursor: "pointer",
                        }}
                      >
                        {isAr ? "محفظة Pi مشبوهة" : "Suspect Pi Wallet"}
                      </button>
                      <button
                        type="button"
                        onClick={() => setReportTargetType("url")}
                        style={{
                          flex: 1,
                          padding: "9px",
                          borderRadius: "10px",
                          border: `1px solid ${borderCol}`,
                          background:
                            reportTargetType === "url"
                              ? "rgba(245,158,11,0.2)"
                              : bgSubCard,
                          color: textPrimary,
                          fontWeight: 700,
                          fontSize: "12px",
                          cursor: "pointer",
                        }}
                      >
                        {isAr ? "رابط تصيد / موقع مزيف" : "Phishing URL / Fake Site"}
                      </button>
                    </div>

                    <input
                      type="text"
                      value={reportSuspect}
                      onChange={(e) => setReportSuspect(e.target.value)}
                      placeholder={
                        reportTargetType === "wallet"
                          ? isAr
                            ? "عنوان المحفظة (G... أو M...)"
                            : "Wallet address (G... or M...)"
                          : isAr
                            ? "الرابط الكامل (https://...)"
                            : "Full URL (https://...)"
                      }
                      style={{
                        width: "100%",
                        boxSizing: "border-box",
                        padding: "11px 12px",
                        borderRadius: "10px",
                        border: `1px solid ${borderCol}`,
                        background: bgSubCard,
                        color: textPrimary,
                        fontSize: "13px",
                      }}
                    />

                    <div
                      style={{
                        display: "grid",
                        gridTemplateColumns: "1fr 1fr",
                        gap: "8px",
                      }}
                    >
                      <input
                        type="date"
                        value={reportDate}
                        onChange={(e) => setReportDate(e.target.value)}
                        style={{
                          width: "100%",
                          boxSizing: "border-box",
                          padding: "10px 12px",
                          borderRadius: "10px",
                          border: `1px solid ${borderCol}`,
                          background: bgSubCard,
                          color: textPrimary,
                          fontSize: "13px",
                        }}
                      />
                      <input
                        type="text"
                        value={reportTxHash}
                        onChange={(e) => setReportTxHash(e.target.value)}
                        placeholder={
                          isAr
                            ? "معرّف المعاملة TxHash (اختياري)"
                            : "TxHash (optional)"
                        }
                        style={{
                          width: "100%",
                          boxSizing: "border-box",
                          padding: "10px 12px",
                          borderRadius: "10px",
                          border: `1px solid ${borderCol}`,
                          background: bgSubCard,
                          color: textPrimary,
                          fontSize: "13px",
                        }}
                      />
                    </div>

                    <textarea
                      rows={3}
                      value={reportSummary}
                      onChange={(e) => setReportSummary(e.target.value)}
                      placeholder={
                        isAr
                          ? "اشرح تفاصيل محاولة الاحتيال أو التصيد بوضوح..."
                          : "Describe the scam or phishing incident clearly..."
                      }
                      style={{
                        width: "100%",
                        boxSizing: "border-box",
                        padding: "11px 12px",
                        borderRadius: "10px",
                        border: `1px solid ${borderCol}`,
                        background: bgSubCard,
                        color: textPrimary,
                        fontSize: "13px",
                        resize: "vertical",
                      }}
                    />

                    <button
                      type="submit"
                      disabled={reportSubmitting}
                      style={{
                        padding: "12px 16px",
                        borderRadius: "12px",
                        border: "none",
                        background: "linear-gradient(135deg, #ef4444, #dc2626)",
                        color: "#fff",
                        fontWeight: 800,
                        fontSize: "14px",
                        cursor: reportSubmitting ? "wait" : "pointer",
                      }}
                    >
                      {reportSubmitting
                        ? isAr
                          ? "جاري توثيق وحفظ البلاغ..."
                          : "Verifying & Saving Report..."
                        : isAr
                          ? "إرسال البلاغ الموثّق"
                          : "Submit Verified Report"}
                    </button>
                  </form>

                  {reportFeedback && (
                    <div
                      style={{
                        padding: "11px 12px",
                        borderRadius: "10px",
                        fontSize: "13px",
                        fontWeight: 600,
                        background:
                          reportFeedback.type === "success"
                            ? "rgba(16,185,129,0.16)"
                            : "rgba(239,68,68,0.16)",
                        color:
                          reportFeedback.type === "success" ? "#34d399" : "#fca5a5",
                      }}
                    >
                      {reportFeedback.text}
                    </div>
                  )}
                </section>

                {/* Live Flagged Registry */}
                <section
                  style={{
                    background: bgCard,
                    border: `1px solid ${borderCol}`,
                    borderRadius: "16px",
                    padding: "18px",
                    display: "grid",
                    gap: "12px",
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                    }}
                  >
                    <h3 style={{ margin: 0, fontSize: "16px", fontWeight: 800 }}>
                      {isAr
                        ? "سجل الأهداف المبلّغ عنها (حي)"
                        : "Live Verified Flagged Registry"}
                    </h3>
                    <button
                      type="button"
                      onClick={() => void loadReportsAndRegistry()}
                      disabled={reportsLoading}
                      style={{
                        padding: "6px 10px",
                        borderRadius: "8px",
                        border: `1px solid ${borderCol}`,
                        background: bgSubCard,
                        color: textPrimary,
                        fontSize: "12px",
                        fontWeight: 700,
                        cursor: "pointer",
                      }}
                    >
                      {reportsLoading
                        ? isAr
                          ? "تحديث..."
                          : "Refreshing..."
                        : isAr
                          ? "تحديث السجل"
                          : "Refresh"}
                    </button>
                  </div>

                  {registrySummary.length === 0 ? (
                    <div
                      style={{
                        padding: "14px",
                        borderRadius: "12px",
                        background: bgSubCard,
                        fontSize: "13px",
                        color: textSecondary,
                      }}
                    >
                      {isAr
                        ? "السجل نظيف حالياً — لا توجد أهداف مسجلة بعد."
                        : "Registry is currently clean — no flagged targets recorded yet."}
                    </div>
                  ) : (
                    <div style={{ display: "grid", gap: "10px" }}>
                      {registrySummary.map((entry, idx) => (
                        <div
                          key={`${entry.target}-${idx}`}
                          style={{
                            padding: "12px",
                            borderRadius: "12px",
                            background: bgSubCard,
                            border: "1px solid rgba(239,68,68,0.35)",
                            display: "grid",
                            gap: "6px",
                            fontSize: "12px",
                          }}
                        >
                          <div
                            style={{
                              display: "flex",
                              justifyContent: "space-between",
                              alignItems: "center",
                              gap: "8px",
                              flexWrap: "wrap",
                            }}
                          >
                            <span
                              style={{
                                fontWeight: 800,
                                color: "#f87171",
                                wordBreak: "break-all",
                              }}
                            >
                              {entry.target}
                            </span>
                            <span
                              style={{
                                padding: "3px 8px",
                                borderRadius: "999px",
                                background: "rgba(239,68,68,0.18)",
                                color: "#fca5a5",
                                fontWeight: 700,
                              }}
                            >
                              {isAr
                                ? `${entry.reportersCount} مُبلّغ موثّق`
                                : `${entry.reportersCount} verified reporter(s)`}
                            </span>
                          </div>
                          <div style={{ color: textPrimary }}>{entry.reason}</div>
                          <div style={{ color: textSecondary }}>
                            {isAr ? "آخر تحديث:" : "Last updated:"} {entry.lastUpdated}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Recent Individual Verified Reports */}
                  {reports.length > 0 && (
                    <div style={{ display: "grid", gap: "8px", marginTop: "6px" }}>
                      <div
                        style={{
                          fontSize: "13px",
                          fontWeight: 800,
                          color: textSecondary,
                        }}
                      >
                        {isAr ? "أحدث البلاغات الفردية الموثقة:" : "Latest Verified Reports:"}
                      </div>
                      {reports.slice(0, 15).map((rep) => (
                        <div
                          key={rep.reportId}
                          style={{
                            padding: "10px 12px",
                            borderRadius: "10px",
                            background: bgSubCard,
                            border: `1px solid ${borderCol}`,
                            fontSize: "12px",
                            display: "grid",
                            gap: "4px",
                          }}
                        >
                          <div
                            style={{
                              display: "flex",
                              justifyContent: "space-between",
                              flexWrap: "wrap",
                              gap: "6px",
                            }}
                          >
                            <span style={{ fontWeight: 800 }}>
                              {rep.reportId} • @{rep.reporterUsername}
                            </span>
                            <span style={{ color: textSecondary }}>
                              {rep.incidentDate}
                            </span>
                          </div>
                          <div style={{ wordBreak: "break-all", color: "#fbbf24" }}>
                            {rep.suspectWalletOrUrl}
                          </div>
                          <div style={{ color: textPrimary }}>{rep.summary}</div>
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              </div>
            )}
          </>
        )}
      </main>
    </div>
  );
}
