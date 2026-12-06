"use client";

import React, { useState } from "react";
import type { PiAuthenticatedUser, TheftEvidenceReport } from "@/types/security";

interface TheftEvidenceBuilderProps {
  user: PiAuthenticatedUser | null;
}

export function TheftEvidenceBuilder({ user }: TheftEvidenceBuilderProps) {
  const [incidentDate, setIncidentDate] = useState("");
  const [suspectWalletOrUrl, setSuspectWalletOrUrl] = useState("");
  const [txHash, setTxHash] = useState("");
  const [summary, setSummary] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [report, setReport] = useState<TheftEvidenceReport | null>(null);
  const [copied, setCopied] = useState(false);

  async function handleGenerate(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setReport(null);
    setCopied(false);

    if (!suspectWalletOrUrl.trim() || !summary.trim()) {
      setError("يرجى إدخال عنوان المحفظة أو الرابط المشبوه ووصف مختصر للواقعة.");
      return;
    }

    setLoading(true);
    try {
      const res = await fetch("/api/reports", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          reporterUsername: user?.username,
          reporterUid: user?.uid,
          incidentDate: incidentDate.trim() || undefined,
          suspectWalletOrUrl: suspectWalletOrUrl.trim(),
          txHash: txHash.trim() || undefined,
          summary: summary.trim(),
        }),
      });
      const json = await res.json();

      if (!res.ok) {
        setError(json.error || "تعذر توليد تقرير الأدلة.");
      } else {
        setReport(json.report as TheftEvidenceReport);
      }
    } catch {
      setError("حدث خطأ أثناء إرسال بيانات التقرير.");
    } finally {
      setLoading(false);
    }
  }

  function formatReportText(r: TheftEvidenceReport): string {
    return [
      "=== TrustMesh Incident & Theft Evidence Report ===",
      `Report ID: ${r.reportId}`,
      `Created At: ${r.createdAt}`,
      `Incident Date: ${r.incidentDate}`,
      `Reporter Username: ${r.reporterUsername}`,
      `Reporter UID: ${r.reporterUid}`,
      `Suspect Target (Wallet / URL): ${r.suspectWalletOrUrl}`,
      `Transaction Hash: ${r.txHash || "N/A"}`,
      "Summary:",
      r.summary,
    ].join("\n");
  }

  async function handleCopy() {
    if (!report || typeof navigator === "undefined" || !navigator.clipboard) return;
    await navigator.clipboard.writeText(formatReportText(report));
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  function handleDownloadTxt() {
    if (!report || typeof window === "undefined") return;
    const blob = new Blob([formatReportText(report)], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${report.reportId}.txt`;
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <section
      style={{
        border: "1px solid #e5e7eb",
        borderRadius: "12px",
        padding: "18px",
        backgroundColor: "#ffffff",
      }}
    >
      <h2 style={{ marginTop: 0, fontSize: "18px" }}>3. توثيق بلاغات السرقة وتوليد تقرير الأدلة</h2>
      <p style={{ color: "#4b5563", fontSize: "14px", marginTop: "4px" }}>
        تنظيم بيانات الواقعة المشبوهة أو محاولة الاحتيال في تقرير مرجعي واضح للنسخ أو الحفظ.
      </p>

      <form onSubmit={handleGenerate} style={{ display: "flex", flexDirection: "column", gap: "10px", marginTop: "12px" }}>
        <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
          <input
            type="date"
            value={incidentDate}
            onChange={(e) => setIncidentDate(e.target.value)}
            aria-label="تاريخ الواقعة"
            style={{
              flex: "1 1 170px",
              padding: "10px 12px",
              borderRadius: "8px",
              border: "1px solid #d1d5db",
              fontSize: "14px",
            }}
          />
          <input
            type="text"
            value={suspectWalletOrUrl}
            onChange={(e) => setSuspectWalletOrUrl(e.target.value)}
            placeholder="عنوان المحفظة أو الرابط المشبوه *"
            aria-label="عنوان المحفظة أو الرابط المشبوه"
            style={{
              flex: "2 1 240px",
              padding: "10px 12px",
              borderRadius: "8px",
              border: "1px solid #d1d5db",
              fontSize: "14px",
            }}
          />
        </div>

        <input
          type="text"
          value={txHash}
          onChange={(e) => setTxHash(e.target.value)}
          placeholder="رقم المعاملة (Transaction Hash) إن وُجد (اختياري)"
          aria-label="رقم المعاملة"
          style={{
            padding: "10px 12px",
            borderRadius: "8px",
            border: "1px solid #d1d5db",
            fontSize: "14px",
          }}
        />

        <textarea
          rows={3}
          value={summary}
          onChange={(e) => setSummary(e.target.value)}
          placeholder="وصف مختصر لما حدث (بدون كتابة أي Passphrase أو مفاتيح سرية) *"
          aria-label="وصف الواقعة"
          style={{
            padding: "10px 12px",
            borderRadius: "8px",
            border: "1px solid #d1d5db",
            fontSize: "14px",
            resize: "vertical",
          }}
        />

        <button
          type="submit"
          disabled={loading}
          style={{
            alignSelf: "flex-start",
            padding: "10px 18px",
            borderRadius: "8px",
            border: "none",
            backgroundColor: "#111827",
            color: "#ffffff",
            fontWeight: 600,
            cursor: loading ? "not-allowed" : "pointer",
          }}
        >
          {loading ? "جاري إنشاء التقرير..." : "توليد تقرير الأدلة"}
        </button>
      </form>

      {error && (
        <p style={{ color: "#dc2626", marginTop: "10px", fontSize: "14px" }}>{error}</p>
      )}

      {report && (
        <div
          style={{
            marginTop: "14px",
            padding: "14px",
            borderRadius: "10px",
            backgroundColor: "#f9fafb",
            border: "1px solid #d1d5db",
            fontSize: "13.5px",
          }}
        >
          <div style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: "8px" }}>
            <strong>رقم التقرير: {report.reportId}</strong>
            <div style={{ display: "flex", gap: "8px" }}>
              <button
                type="button"
                onClick={handleCopy}
                style={{
                  padding: "6px 12px",
                  borderRadius: "6px",
                  border: "1px solid #d1d5db",
                  backgroundColor: "#ffffff",
                  cursor: "pointer",
                }}
              >
                {copied ? "تم النسخ ✓" : "نسخ التقرير"}
              </button>
              <button
                type="button"
                onClick={handleDownloadTxt}
                style={{
                  padding: "6px 12px",
                  borderRadius: "6px",
                  border: "1px solid #d1d5db",
                  backgroundColor: "#ffffff",
                  cursor: "pointer",
                }}
              >
                تنزيل TXT
              </button>
            </div>
          </div>

          <pre
            style={{
              marginTop: "10px",
              marginBottom: 0,
              whiteSpace: "pre-wrap",
              wordBreak: "break-word",
              fontFamily: "monospace",
              fontSize: "12.5px",
              backgroundColor: "#ffffff",
              padding: "10px",
              borderRadius: "8px",
              border: "1px solid #e5e7eb",
            }}
          >
            {formatReportText(report)}
          </pre>
        </div>
      )}
    </section>
  );
}
