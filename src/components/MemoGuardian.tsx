"use client";

import React, { useState } from "react";
import type { MemoAlertItem } from "@/types/security";

interface MemoGuardResponse {
  walletAddress: string;
  alerts: MemoAlertItem[];
  note?: string;
}

export function MemoGuardian() {
  const [walletAddress, setWalletAddress] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<MemoGuardResponse | null>(null);

  async function handleInspect(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setData(null);

    const trimmed = walletAddress.trim();
    if (!trimmed) {
      setError("يرجى إدخال عنوان محفظة يبدأ بـ G لفحص معاملات الـ Memo.");
      return;
    }

    setLoading(true);
    try {
      const res = await fetch("/api/memo-guard", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ walletAddress: trimmed }),
      });
      const json = await res.json();

      if (!res.ok) {
        setError(json.error || "تعذر فحص معاملات الـ Memo.");
      } else {
        setData(json as MemoGuardResponse);
      }
    } catch {
      setError("حدث خطأ أثناء الاتصال بخدمة حارس الميمو.");
    } finally {
      setLoading(false);
    }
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
      <h2 style={{ marginTop: 0, fontSize: "18px" }}>2. حارس الميمو (Memo Guardian)</h2>
      <p style={{ color: "#4b5563", fontSize: "14px", marginTop: "4px" }}>
        رصد المعاملات الواردة لعنوان عام والتحقق من وجود مبالغ Dust ضئيلة أو نصوص Memo مشبوهة.
      </p>

      <form onSubmit={handleInspect} style={{ display: "flex", gap: "8px", flexWrap: "wrap", marginTop: "12px" }}>
        <input
          type="text"
          value={walletAddress}
          onChange={(e) => setWalletAddress(e.target.value)}
          placeholder="عنوان المحفظة العام (يبدأ بحرف G)"
          aria-label="عنوان المحفظة لفحص الميمو"
          style={{
            flex: "1 1 240px",
            padding: "10px 12px",
            borderRadius: "8px",
            border: "1px solid #d1d5db",
            fontSize: "14px",
          }}
        />
        <button
          type="submit"
          disabled={loading}
          style={{
            padding: "10px 18px",
            borderRadius: "8px",
            border: "none",
            backgroundColor: "#111827",
            color: "#ffffff",
            fontWeight: 600,
            cursor: loading ? "not-allowed" : "pointer",
          }}
        >
          {loading ? "جاري الرصد..." : "فحص الميمو"}
        </button>
      </form>

      {error && (
        <p style={{ color: "#dc2626", marginTop: "10px", fontSize: "14px" }}>{error}</p>
      )}

      {data && (
        <div style={{ marginTop: "14px" }}>
          {data.note && (
            <p style={{ fontSize: "13px", color: "#4b5563", backgroundColor: "#f9fafb", padding: "10px", borderRadius: "8px" }}>
              {data.note}
            </p>
          )}

          {data.alerts.length === 0 ? (
            <p style={{ fontSize: "14px", color: "#374151" }}>لا توجد معاملات واردة حديثة معروضة لهذا العنوان.</p>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
              {data.alerts.map((item) => {
                const isFlagged = Boolean(item.suspiciousReason);
                return (
                  <div
                    key={item.txId}
                    style={{
                      padding: "12px",
                      borderRadius: "10px",
                      backgroundColor: isFlagged ? "#fffbeb" : "#f9fafb",
                      border: `1px solid ${isFlagged ? "#f59e0b" : "#e5e7eb"}`,
                      fontSize: "13.5px",
                    }}
                  >
                    <div style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: "6px" }}>
                      <strong>المبلغ: {item.amount}</strong>
                      <span style={{ color: "#6b7280" }}>{new Date(item.createdAt).toLocaleString("ar-EG")}</span>
                    </div>
                    <div style={{ marginTop: "6px", wordBreak: "break-all" }}>
                      <strong>من:</strong> {item.fromAccount}
                    </div>
                    <div style={{ marginTop: "4px" }}>
                      <strong>Memo:</strong> {item.memo ? item.memo : "لا يوجد نص Memo"}
                    </div>
                    {item.suspiciousReason && (
                      <div style={{ marginTop: "8px", color: "#b45309", fontWeight: 600 }}>
                        تنبيه: {item.suspiciousReason}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
