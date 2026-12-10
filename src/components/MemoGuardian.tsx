// Updated: 2026-12-10
"use client";

import React, { useState } from "react";
import type { MemoAlertItem } from "@/types/security";

interface MemoGuardianProps {
  isAr?: boolean;
  defaultWallet?: string;
}

interface MemoGuardApiResult {
  wallet: string;
  inspectedTransactions: number;
  suspiciousCount: number;
  alerts: MemoAlertItem[];
}

type AlertRecord = MemoAlertItem & {
  id?: string;
  txId?: string;
  txHash?: string;
  createdAt?: string;
  from?: string;
  fromAccount?: string;
  to?: string;
  amount?: string;
  memoText?: string;
  memo?: string;
  risk?: "high" | "medium" | "low";
  reasonAr?: string;
  reasonEn?: string;
  suspiciousReason?: string;
};

export default function MemoGuardian({
  isAr = true,
  defaultWallet = "",
}: MemoGuardianProps) {
  const [wallet, setWallet] = useState(defaultWallet);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [data, setData] = useState<MemoGuardApiResult | null>(null);

  async function handleInspect(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);

    const cleanWallet = wallet.trim();
    if (!cleanWallet) {
      setErrorMsg(
        isAr
          ? "يرجى إدخال عنوان محفظة Pi لفحص رسائل Memo."
          : "Please enter a Pi wallet address to inspect transaction memos."
      );
      return;
    }

    setLoading(true);
    try {
      const res = await fetch(
        `/api/memo-guard?wallet=${encodeURIComponent(cleanWallet)}`,
        { cache: "no-store" }
      );
      const payload = await res.json();
      if (!res.ok) {
        setErrorMsg(
          payload?.error ||
            (isAr ? "تعذر إتمام فحص الرسائل." : "Failed to inspect memos.")
        );
        setData(null);
      } else {
        setData(payload as MemoGuardApiResult);
      }
    } catch {
      setErrorMsg(
        isAr
          ? "حدث خطأ في الاتصال بالخادم أثناء الفحص."
          : "Network error while inspecting wallet memos."
      );
      setData(null);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div
      dir={isAr ? "rtl" : "ltr"}
      style={{
        border: "1px solid rgba(148, 163, 184, 0.25)",
        borderRadius: "14px",
        padding: "16px",
        background: "rgba(15, 23, 42, 0.55)",
      }}
    >
      <div style={{ marginBottom: "12px" }}>
        <h3 style={{ margin: 0, fontSize: "16px", fontWeight: 700 }}>
          {isAr
            ? "حارس رسائل المعاملات (Memo Guardian)"
            : "Transaction Memo Guardian"}
        </h3>
        <p style={{ margin: "4px 0 0", fontSize: "13px", opacity: 0.85 }}>
          {isAr
            ? "فحص رسائل Memo الواردة على معاملات المحفظة لرصد روابط التصيّد أو رسائل الاستدراج."
            : "Inspect wallet transaction memos for phishing links or deceptive bait messages."}
        </p>
      </div>

      <form
        onSubmit={handleInspect}
        style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}
      >
        <input
          type="text"
          value={wallet}
          onChange={(e) => setWallet(e.target.value)}
          placeholder={
            isAr
              ? "عنوان المحفظة (يبدأ بـ G أو M)"
              : "Wallet address (starts with G or M)"
          }
          style={{
            flex: "1 1 240px",
            padding: "10px 12px",
            borderRadius: "10px",
            border: "1px solid rgba(148, 163, 184, 0.35)",
            background: "rgba(2, 6, 23, 0.75)",
            color: "inherit",
            fontSize: "13px",
          }}
        />
        <button
          type="submit"
          disabled={loading}
          style={{
            padding: "10px 16px",
            borderRadius: "10px",
            border: "none",
            fontWeight: 700,
            fontSize: "13px",
            cursor: loading ? "not-allowed" : "pointer",
            background: "#eab308",
            color: "#0f172a",
          }}
        >
          {loading
            ? isAr
              ? "جاري الفحص..."
              : "Scanning..."
            : isAr
              ? "فحص الـ Memo"
              : "Scan Memos"}
        </button>
      </form>

      {errorMsg && (
        <div
          style={{
            marginTop: "10px",
            padding: "10px 12px",
            borderRadius: "10px",
            background: "rgba(239, 68, 68, 0.16)",
            border: "1px solid rgba(239, 68, 68, 0.45)",
            fontSize: "13px",
          }}
        >
          {errorMsg}
        </div>
      )}

      {data && (
        <div style={{ marginTop: "14px" }}>
          <div
            style={{
              display: "flex",
              gap: "12px",
              flexWrap: "wrap",
              fontSize: "12px",
              opacity: 0.9,
              marginBottom: "10px",
            }}
          >
            <span>
              {isAr ? "المعاملات المفحوصة:" : "Inspected Txs:"}{" "}
              <strong>{data.inspectedTransactions}</strong>
            </span>
            <span>
              {isAr ? "التنبيهات المشبوهة:" : "Suspicious Alerts:"}{" "}
              <strong>{data.suspiciousCount}</strong>
            </span>
          </div>

          {data.alerts.length === 0 ? (
            <div
              style={{
                padding: "12px",
                borderRadius: "10px",
                background: "rgba(34, 197, 94, 0.12)",
                border: "1px solid rgba(34, 197, 94, 0.35)",
                fontSize: "13px",
              }}
            >
              {isAr
                ? "لم يتم رصد رسائل Memo مشبوهة في المعاملات المفحوصة."
                : "No suspicious transaction memos detected in inspected transactions."}
            </div>
          ) : (
            <div
              style={{ display: "flex", flexDirection: "column", gap: "10px" }}
            >
              {data.alerts.map((rawItem, idx) => {
                const item = rawItem as AlertRecord;
                const reasonText =
                  (isAr ? item.reasonAr : item.reasonEn) ||
                  item.suspiciousReason ||
                  (isAr
                    ? "رسالة معاملة مشبوهة تستدعي الحذر."
                    : "Suspicious memo detected.");
                const memoContent = item.memoText || item.memo || "";
                const rowKey =
                  item.id || item.txId || item.txHash || `memo-alert-${idx}`;

                return (
                  <div
                    key={rowKey}
                    style={{
                      padding: "12px",
                      borderRadius: "10px",
                      background: "rgba(239, 68, 68, 0.12)",
                      border: "1px solid rgba(239, 68, 68, 0.35)",
                      fontSize: "13px",
                    }}
                  >
                    <div style={{ fontWeight: 700, marginBottom: "4px" }}>
                      {reasonText}
                    </div>
                    {memoContent && (
                      <div style={{ fontSize: "12px", opacity: 0.9 }}>
                        {isAr ? "نص الرسالة:" : "Memo:"} {memoContent}
                      </div>
                    )}
                    {item.txHash && (
                      <div
                        style={{
                          fontSize: "11px",
                          opacity: 0.75,
                          marginTop: "4px",
                          wordBreak: "break-all",
                        }}
                      >
                        Tx: {item.txHash}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
