"use client";

import React, { useEffect, useState } from "react";
import { authenticateWithPi, initPiSdk } from "@/lib/pi-client";
import type { PiAuthenticatedUser, VerifyAuthResponse } from "@/types/security";

interface PiAuthGateProps {
  user: PiAuthenticatedUser | null;
  onUserChange: (user: PiAuthenticatedUser | null) => void;
}

export function PiAuthGate({ user, onUserChange }: PiAuthGateProps) {
  const [sdkReady, setSdkReady] = useState(false);
  const [loading, setLoading] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      initPiSdk(false);
      setSdkReady(Boolean(typeof window !== "undefined" && window.Pi));
    }, 300);

    return () => clearTimeout(timer);
  }, []);

  async function handlePiLogin() {
    setError(null);
    setStatusMessage(null);
    setLoading(true);

    try {
      const authData = await authenticateWithPi();
      const verifyRes = await fetch("/api/auth/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ accessToken: authData.accessToken }),
      });

      const verified = (await verifyRes.json()) as VerifyAuthResponse;
      if (!verifyRes.ok || !verified.authenticated || !verified.user) {
        setError(verified.error || "فشل التحقق من هوية Pi على السيرفر.");
        onUserChange(null);
        return;
      }

      onUserChange(verified.user);
      setStatusMessage(`تم التحقق بنجاح لحساب @${verified.user.username}`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "تعذر إتمام المصادقة حاليًا.";
      setError(msg);
    } finally {
      setLoading(false);
    }
  }

  function handleLogout() {
    onUserChange(null);
    setStatusMessage("تم إنهاء الجلسة المحلية في الواجهة.");
    setError(null);
  }

  return (
    <section
      style={{
        border: "1px solid #e5e7eb",
        borderRadius: "12px",
        padding: "16px 18px",
        backgroundColor: "#ffffff",
        display: "flex",
        justifyContent: "space-between",
        alignItems: "center",
        flexWrap: "wrap",
        gap: "12px",
      }}
    >
      <div>
        <div style={{ fontWeight: 700, fontSize: "15px", color: "#111827" }}>
          {user ? `حساب موثّق: @${user.username}` : "حالة الجلسة: وضع استعراض / غير موثّق"}
        </div>
        <div style={{ fontSize: "13px", color: "#4b5563", marginTop: "3px" }}>
          {sdkReady
            ? "Pi SDK متاح داخل Pi Browser — المصادقة تتم وتُؤكد عبر السيرفر."
            : "يمكنك استخدام أدوات الفحص والتوثيق الآن، أو فتح التطبيق داخل Pi Browser لتوثيق الهوية."}
        </div>
        {statusMessage && (
          <div style={{ fontSize: "13px", color: "#047857", marginTop: "4px", fontWeight: 600 }}>
            {statusMessage}
          </div>
        )}
        {error && (
          <div style={{ fontSize: "13px", color: "#dc2626", marginTop: "4px" }}>
            {error}
          </div>
        )}
      </div>

      <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
        {!user ? (
          <button
            type="button"
            onClick={handlePiLogin}
            disabled={loading}
            style={{
              padding: "10px 16px",
              borderRadius: "8px",
              border: "none",
              backgroundColor: "#4f46e5",
              color: "#ffffff",
              fontWeight: 600,
              cursor: loading ? "not-allowed" : "pointer",
            }}
          >
            {loading ? "جاري التحقق..." : "توثيق الدخول عبر Pi"}
          </button>
        ) : (
          <button
            type="button"
            onClick={handleLogout}
            style={{
              padding: "9px 14px",
              borderRadius: "8px",
              border: "1px solid #d1d5db",
              backgroundColor: "#ffffff",
              color: "#111827",
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            إنهاء الجلسة
          </button>
        )}
      </div>
    </section>
  );
}
