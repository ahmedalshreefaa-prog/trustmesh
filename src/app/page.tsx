"use client";

import React, { useState } from "react";
import { PiAuthGate } from "@/components/PiAuthGate";
import type {
  MemoAlertItem,
  PiAuthenticatedUser,
  RiskLevel,
  TheftEvidenceReport,
  ThreatScanResult,
} from "@/types/security";

type ActiveTab = "scanner" | "memos" | "reports";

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

function getRiskBadgeStyle(level: RiskLevel): React.CSSProperties {
  switch (level) {
    case "safe":
      return { backgroundColor: "#dcfce7", color: "#166534", border: "1px solid #86efac" };
    case "suspicious":
      return { backgroundColor: "#fef9c3", color: "#854d0e", border: "1px solid #fde047" };
    case "malicious":
      return { backgroundColor: "#fee2e2", color: "#991b1b", border: "1px solid #fca5a5" };
    default:
      return { backgroundColor: "#f3f4f6", color: "#374151", border: "1px solid #d1d5db" };
  }
}

function buildLocalPreviewScan(target: string, targetType: "url" | "wallet"): ThreatScanResult {
  const normalized = target.trim().toLowerCase();
  let riskLevel: RiskLevel = "safe";
  let score = 12;
  const reasons: string[] = ["لم يتم رصد مؤشرات خطورة فورية في الفحص الأولي."];

  if (
    normalized.includes("claim") ||
    normalized.includes("free-pi") ||
    normalized.includes("verify-wallet") ||
    normalized.includes("airdrop")
  ) {
    riskLevel = "malicious";
    score = 92;
    reasons.splice(0, reasons.length, "الكلمات المفتاحية ترتبط بنماذج تصيد أو سحب أرصدة شائعة.");
  } else if (normalized.includes("http://") || normalized.length < 6) {
    riskLevel = "suspicious";
    score = 58;
    reasons.splice(0, reasons.length, "المدخل يحتاج تحققاً إضافياً من مصدره أو بروتوكوله.");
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

export default function HomePage() {
  const [user, setUser] = useState<PiAuthenticatedUser | null>(null);
  const [activeTab, setActiveTab] = useState<ActiveTab>("scanner");

  // حالة فحص التهديدات
  const [targetInput, setTargetInput] = useState("");
  const [targetType, setTargetType] = useState<"url" | "wallet">("url");
  const [scanning, setScanning] = useState(false);
  const [scanResult, setScanResult] = useState<ThreatScanResult | null>(null);
  const [scanNote, setScanNote] = useState<string | null>(null);

  // حالة تنبيهات Memo
  const [memos] = useState<MemoAlertItem[]>(SAMPLE_MEMOS);
  const [onlySuspiciousMemos, setOnlySuspiciousMemos] = useState(true);

  // حالة بلاغات الأدلة
  const [suspectTarget, setSuspectTarget] = useState("");
  const [incidentDate, setIncidentDate] = useState("2026-12-08");
  const [txHash, setTxHash] = useState("");
  const [summary, setSummary] = useState("");
  const [reports, setReports] = useState<TheftEvidenceReport[]>([]);
  const [reportFeedback, setReportFeedback] = useState<string | null>(null);

  async function handleScanSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!targetInput.trim()) return;

    setScanning(true);
    setScanNote(null);

    try {
      const res = await fetch("/api/scan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ target: targetInput.trim(), targetType }),
      });

      if (res.ok) {
        const data = (await res.json()) as ThreatScanResult;
        setScanResult(data);
        setScanNote("تم الفحص عبر نقطة النهاية /api/scan.");
        return;
      }
    } catch {
      // fallback للمعاينة المحلية قبل ربط الـ API
    } finally {
      setScanning(false);
    }

    const preview = buildLocalPreviewScan(targetInput, targetType);
    setScanResult(preview);
    setScanNote("معاينة فحص محلية (سيتم ربطها بـ /api/scan في الخطوة المخصصة للربط).");
  }

  function handleAddReport(e: React.FormEvent) {
    e.preventDefault();
    if (!suspectTarget.trim() || !summary.trim()) {
      setReportFeedback("يرجى إدخال المحفظة أو الرابط المشتبه به وملخص الحادثة.");
      return;
    }

    const newReport: TheftEvidenceReport = {
      reportId: `TM-${Date.now().toString().slice(-6)}`,
      reporterUsername: user?.username || "guest_preview",
      reporterUid: user?.uid || "preview-uid",
      incidentDate,
      suspectWalletOrUrl: suspectTarget.trim(),
      txHash: txHash.trim() || undefined,
      summary: summary.trim(),
      createdAt: new Date().toLocaleString("ar-EG"),
    };

    setReports((prev) => [newReport, ...prev]);
    setSuspectTarget("");
    setTxHash("");
    setSummary("");
    setReportFeedback(`تم تسجيل البلاغ رقم ${newReport.reportId} داخل الجلسة الحالية.`);
  }

  const visibleMemos = onlySuspiciousMemos
    ? memos.filter((item) => Boolean(item.suspiciousReason))
    : memos;

  return (
    <div
      dir="rtl"
      style={{
        minHeight: "100vh",
        backgroundColor: "#f8fafc",
        color: "#0f172a",
        fontFamily: "system-ui, -apple-system, sans-serif",
        padding: "24px 16px 48px",
      }}
    >
      <div style={{ maxWidth: "920px", margin: "0 auto", display: "grid", gap: "18px" }}>
        {/* رأس التطبيق */}
        <header
          style={{
            backgroundColor: "#0f172a",
            color: "#ffffff",
            borderRadius: "14px",
            padding: "20px 22px",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: "12px",
          }}
        >
          <div>
            <div style={{ fontSize: "12px", color: "#93c5fd", fontWeight: 700 }}>
              TRUSTMESH SECURITY WORKSPACE • PREVIEW
            </div>
            <h1 style={{ margin: "4px 0 0", fontSize: "22px", fontWeight: 800 }}>
              منصة TrustMesh لفحص التهديدات وحماية معاملات Pi
            </h1>
            <p style={{ margin: "6px 0 0", fontSize: "13px", color: "#cbd5e1" }}>
              لا يُطلب أي Passphrase أبدًا — احتفظ بمفاتيحك خارج الجهاز وأغلق الجلسة عند الانتهاء.
            </p>
          </div>
          <span
            style={{
              fontSize: "12px",
              padding: "6px 10px",
              borderRadius: "999px",
              backgroundColor: "rgba(255,255,255,0.12)",
              color: "#e2e8f0",
            }}
          >
            Next.js App Router
          </span>
        </header>

        {/* بوابة المصادقة */}
        <PiAuthGate user={user} onUserChange={setUser} />

        {/* شريط التبويبات */}
        <nav style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
          {(
            [
              { id: "scanner", label: "1. فحص الروابط والمحافظ" },
              { id: "memos", label: "2. تنبيهات Memo المشبوهة" },
              { id: "reports", label: "3. تسجيل بلاغ أدلة" },
            ] as const
          ).map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                style={{
                  padding: "10px 16px",
                  borderRadius: "10px",
                  border: active ? "1px solid #1d4ed8" : "1px solid #cbd5e1",
                  backgroundColor: active ? "#2563eb" : "#ffffff",
                  color: active ? "#ffffff" : "#1e293b",
                  fontWeight: 700,
                  fontSize: "14px",
                  cursor: "pointer",
                }}
              >
                {tab.label}
              </button>
            );
          })}
        </nav>

        {/* التبويب الأول: فحص التهديدات */}
        {activeTab === "scanner" && (
          <section
            style={{
              backgroundColor: "#ffffff",
              border: "1px solid #e2e8f0",
              borderRadius: "14px",
              padding: "20px",
              display: "grid",
              gap: "16px",
            }}
          >
            <div>
              <h2 style={{ margin: 0, fontSize: "18px" }}>فحص رابط أو عنوان محفظة</h2>
              <p style={{ margin: "4px 0 0", fontSize: "13px", color: "#64748b" }}>
                أدخل الرابط أو المحفظة لاختبار واجهة الفحص وعرض مؤشر الخطورة والأسباب.
              </p>
            </div>

            <form
              onSubmit={handleScanSubmit}
              style={{ display: "flex", gap: "10px", flexWrap: "wrap", alignItems: "center" }}
            >
              <select
                value={targetType}
                onChange={(e) => setTargetType(e.target.value as "url" | "wallet")}
                style={{
                  padding: "10px 12px",
                  borderRadius: "8px",
                  border: "1px solid #cbd5e1",
                  backgroundColor: "#ffffff",
                  fontSize: "14px",
                }}
              >
                <option value="url">رابط (URL)</option>
                <option value="wallet">محفظة (Wallet)</option>
              </select>

              <input
                type="text"
                value={targetInput}
                onChange={(e) => setTargetInput(e.target.value)}
                placeholder={
                  targetType === "url"
                    ? "مثال: https://example-claim.test"
                    : "مثال: GCK7...49PQ"
                }
                style={{
                  flex: "1 1 280px",
                  padding: "10px 12px",
                  borderRadius: "8px",
                  border: "1px solid #cbd5e1",
                  fontSize: "14px",
                }}
              />

              <button
                type="submit"
                disabled={scanning}
                style={{
                  padding: "10px 18px",
                  borderRadius: "8px",
                  border: "none",
                  backgroundColor: "#0f172a",
                  color: "#ffffff",
                  fontWeight: 700,
                  cursor: scanning ? "not-allowed" : "pointer",
                }}
              >
                {scanning ? "جاري الفحص..." : "فحص الآن"}
              </button>
            </form>

            {scanNote && (
              <div style={{ fontSize: "12px", color: "#475569" }}>{scanNote}</div>
            )}

            {scanResult && (
              <div
                style={{
                  border: "1px solid #e2e8f0",
                  borderRadius: "12px",
                  padding: "16px",
                  backgroundColor: "#f8fafc",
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
                  <strong style={{ fontSize: "15px" }}>{scanResult.target}</strong>
                  <span
                    style={{
                      ...getRiskBadgeStyle(scanResult.riskLevel),
                      padding: "4px 10px",
                      borderRadius: "999px",
                      fontSize: "12px",
                      fontWeight: 700,
                    }}
                  >
                    {scanResult.riskLevel.toUpperCase()} • درجة الخطورة: {scanResult.score}/100
                  </span>
                </div>
                <ul style={{ margin: 0, paddingRight: "18px", fontSize: "13px", color: "#334155" }}>
                  {scanResult.reasons.map((r, idx) => (
                    <li key={idx}>{r}</li>
                  ))}
                </ul>
              </div>
            )}
          </section>
        )}

        {/* التبويب الثاني: تنبيهات Memo */}
        {activeTab === "memos" && (
          <section
            style={{
              backgroundColor: "#ffffff",
              border: "1px solid #e2e8f0",
              borderRadius: "14px",
              padding: "20px",
              display: "grid",
              gap: "14px",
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
                <h2 style={{ margin: 0, fontSize: "18px" }}>مراقبة تنبيهات Memo</h2>
                <p style={{ margin: "4px 0 0", fontSize: "13px", color: "#64748b" }}>
                  عرض المعاملات التي تحتوي على روابط أو رسائل Memo تحتاج انتباهاً.
                </p>
              </div>
              <label style={{ display: "flex", alignItems: "center", gap: "6px", fontSize: "13px" }}>
                <input
                  type="checkbox"
                  checked={onlySuspiciousMemos}
                  onChange={(e) => setOnlySuspiciousMemos(e.target.checked)}
                />
                إظهار المشبوه فقط
              </label>
            </div>

            <div style={{ display: "grid", gap: "10px" }}>
              {visibleMemos.map((item) => (
                <div
                  key={item.txId}
                  style={{
                    border: "1px solid #e2e8f0",
                    borderRadius: "10px",
                    padding: "14px",
                    backgroundColor: item.suspiciousReason ? "#fffbeb" : "#ffffff",
                    display: "grid",
                    gap: "6px",
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      fontSize: "13px",
                      fontWeight: 700,
                    }}
                  >
                    <span>
                      معاملة: {item.txId} • {item.amount}
                    </span>
                    <span style={{ color: "#64748b", fontWeight: 500 }}>{item.createdAt}</span>
                  </div>
                  <div style={{ fontSize: "13px", color: "#334155" }}>
                    المرسل: <code>{item.fromAccount}</code> | Memo: <code>{item.memo || "—"}</code>
                  </div>
                  {item.suspiciousReason && (
                    <div style={{ fontSize: "13px", color: "#92400e", fontWeight: 600 }}>
                      تنبيه: {item.suspiciousReason}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </section>
        )}

        {/* التبويب الثالث: بلاغات الأدلة */}
        {activeTab === "reports" && (
          <section
            style={{
              backgroundColor: "#ffffff",
              border: "1px solid #e2e8f0",
              borderRadius: "14px",
              padding: "20px",
              display: "grid",
              gap: "16px",
            }}
          >
            <div>
              <h2 style={{ margin: 0, fontSize: "18px" }}>تسجيل بلاغ أدلة</h2>
              <p style={{ margin: "4px 0 0", fontSize: "13px", color: "#64748b" }}>
                توثيق بيانات الحادثة أو المحفظة/الرابط المشتبه به لمراجعتها وتصديرها لاحقاً.
              </p>
            </div>

            <form onSubmit={handleAddReport} style={{ display: "grid", gap: "12px" }}>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: "10px" }}>
                <input
                  type="text"
                  value={suspectTarget}
                  onChange={(e) => setSuspectTarget(e.target.value)}
                  placeholder="المحفظة أو الرابط المشتبه به *"
                  style={{ padding: "10px 12px", borderRadius: "8px", border: "1px solid #cbd5e1" }}
                />
                <input
                  type="date"
                  value={incidentDate}
                  onChange={(e) => setIncidentDate(e.target.value)}
                  style={{ padding: "10px 12px", borderRadius: "8px", border: "1px solid #cbd5e1" }}
                />
                <input
                  type="text"
                  value={txHash}
                  onChange={(e) => setTxHash(e.target.value)}
                  placeholder="رقم المعاملة / Tx Hash (اختياري)"
                  style={{ padding: "10px 12px", borderRadius: "8px", border: "1px solid #cbd5e1" }}
                />
              </div>

              <textarea
                rows={3}
                value={summary}
                onChange={(e) => setSummary(e.target.value)}
                placeholder="اكتب ملخصاً واضحاً لما حدث *"
                style={{ padding: "10px 12px", borderRadius: "8px", border: "1px solid #cbd5e1" }}
              />

              <div>
                <button
                  type="submit"
                  style={{
                    padding: "10px 18px",
                    borderRadius: "8px",
                    border: "none",
                    backgroundColor: "#2563eb",
                    color: "#ffffff",
                    fontWeight: 700,
                    cursor: "pointer",
                  }}
                >
                  حفظ البلاغ في الجلسة
                </button>
              </div>
            </form>

            {reportFeedback && (
              <div style={{ fontSize: "13px", color: "#047857", fontWeight: 600 }}>
                {reportFeedback}
              </div>
            )}

            {reports.length > 0 && (
              <div style={{ display: "grid", gap: "10px" }}>
                {reports.map((rep) => (
                  <div
                    key={rep.reportId}
                    style={{
                      border: "1px solid #e2e8f0",
                      borderRadius: "10px",
                      padding: "12px 14px",
                      backgroundColor: "#f8fafc",
                      fontSize: "13px",
                    }}
                  >
                    <strong>
                      {rep.reportId} • {rep.suspectWalletOrUrl}
                    </strong>{" "}
                    <span style={{ color: "#64748b" }}>({rep.incidentDate})</span>
                    <div style={{ marginTop: "4px", color: "#334155" }}>{rep.summary}</div>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}
      </div>
    </div>
  );
}
