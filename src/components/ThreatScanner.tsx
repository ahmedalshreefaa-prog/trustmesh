// Updated: 2026-12-10
"use client";

import React, { useState } from "react";
import type { ThreatScanResult } from "@/types/security";

const badgeStyle: Record<ThreatScanResult["riskLevel"], { bg: string; border: string; label: string }> = {
  safe: { bg: "#ecfdf5", border: "#10b981", label: "آمن نسبيًا (Safe)" },
  suspicious: { bg: "#fffbeb", border: "#f59e0b", label: "مشبوه (Suspicious)" },
  malicious: { bg: "#fef2f2", border: "#ef4444", label: "خطير / احتيالي (Malicious)" },
  unknown: { bg: "#f3f4f6", border: "#6b7280", label: "غير معروف / غير مكتمل (Unknown)" },
};

export function ThreatScanner() {
  const [target, setTarget] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ThreatScanResult | null>(null);

  async function handleScan(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setResult(null);

    const trimmed = target.trim();
    if (!trimmed) {
      setError("يرجى إدخال رابط موقع أو عنوان محفظة يبدأ بـ G للفحص.");
      return;
    }

    setLoading(true);
    try {
      // جلب التوكن من التخزين المحلي (أو المكان اللي بتخزن فيه توكن Pi)
      const token = localStorage.getItem("pi_access_token");

      const res = await fetch("/api/scan", {
        method: "POST",
        headers: { 
          "Content-Type": "application/json",
          // نضيف التوكن هنا عشان السيرفر يقبل الطلب
          ...(token ? { "Authorization": `Bearer ${token}` } : {})
        },
        // ضفنا isAr عشان السيرفر يرد بالعربي لو فيه مشكلة
        body: JSON.stringify({ target: trimmed, isAr: true }),
      });
      const data = await res.json();

      if (!res.ok) {
        setError(data.error || "تعذر إتمام الفحص.");
      } else {
        setResult(data as ThreatScanResult);
      }
    } catch {
      setError("حدث خطأ في الاتصال بخدمة الفحص.");
    } finally {
      setLoading(false);
    }
  }

  const currentBadge = result ? badgeStyle[result.riskLevel] : null;

  return (
    <section
      style={{
        border: "1px solid #e5e7eb",
        borderRadius: "12px",
        padding: "18px",
        backgroundColor: "#ffffff",
      }}
    >
      <h2 style={{ marginTop: 0, fontSize: "18px" }}>1. الفحص الفوري للروابط والمحافظ</h2>
      <p style={{ color: "#4b5563", fontSize: "14px", marginTop: "4px" }}>
        تحقق سريع من الروابط المشبوهة أو صيغة عناوين المحافظ قبل التفاعل أو إرسال أي معاملة.
      </p>

      <form onSubmit={handleScan} style={{ display: "flex", gap: "8px", flexWrap: "wrap", marginTop: "12px" }}>
        <input
          type="text"
          value={target}
          onChange={(e) => setTarget(e.target.value)}
          placeholder="مثال: https://example.com أو G..."
          aria-label="الرابط أو عنوان المحفظة"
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
          {loading ? "جاري الفحص..." : "فحص الآن"}
        </button>
      </form>

      {error && (
        <p style={{ color: "#dc2626", marginTop: "10px", fontSize: "14px" }}>{error}</p>
      )}

      {result && currentBadge && (
        <div
          style={{
            marginTop: "14px",
            padding: "14px",
            borderRadius: "10px",
            backgroundColor: currentBadge.bg,
            border: `1px solid ${currentBadge.border}`,
          }}
        >
          <div style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: "8px" }}>
            <strong>{currentBadge.label}</strong>
            <span style={{ fontSize: "13px" }}>
              مؤشر الخطورة: <strong>{result.score}/100</strong> | النوع:{" "}
              <strong>{result.targetType === "wallet" ? "محفظة" : "رابط"}</strong>
            </span>
          </div>

          <ul style={{ marginTop: "10px", marginBottom: 0, paddingInlineStart: "20px", fontSize: "14px" }}>
            {(result.reasons ?? []).map((reason, idx) => (
              <li key={idx}>{reason}</li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
