"use client";

import React, { useEffect, useState } from "react";
import { authenticateWithPi, initPiSdk } from "@/lib/pi-client";
import type { PiAuthenticatedUser, VerifyAuthResponse } from "@/types/security";

interface PiAuthGateProps {
  user: PiAuthenticatedUser | null;
  onUserChange: (user: PiAuthenticatedUser | null) => void;
  lang?: "ar" | "en";
  theme?: "dark" | "light";
}

export function PiAuthGate({
  user,
  onUserChange,
  lang = "ar",
  theme = "dark",
}: PiAuthGateProps) {
  const [sdkReady, setSdkReady] = useState(false);
  const [loading, setLoading] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const isAr = lang === "ar";
  const isDark = theme === "dark";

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
        setError(
          verified.error ||
            (isAr
              ? "فشل التحقق من هوية Pi على السيرفر."
              : "Server verification of Pi identity failed.")
        );
        onUserChange(null);
        return;
      }

      onUserChange(verified.user);
      setStatusMessage(
        isAr
          ? `تم التحقق بنجاح لحساب @${verified.user.username}`
          : `Verified account @${verified.user.username}`
      );
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : isAr
            ? "تعذر إتمام المصادقة حاليًا."
            : "Unable to complete authentication right now.";
      setError(msg);
    } finally {
      setLoading(false);
    }
  }

  function handleLogout() {
    onUserChange(null);
    setStatusMessage(
      isAr ? "تم إنهاء الجلسة المحلية في الواجهة." : "Local session cleared in workspace."
    );
    setError(null);
  }

  const boxBg = isDark ? "#0f172a" : "#ffffff";
  const boxBorder = isDark ? "#1e293b" : "#e2e8f0";
  const titleColor = isDark ? "#f8fafc" : "#0f172a";
  const descColor = isDark ? "#94a3b8" : "#475569";

  return (
    <section
      style={{
        border: `1px solid ${boxBorder}`,
        borderRadius: "16px",
        padding: "16px 18px",
        backgroundColor: boxBg,
        display: "flex",
        justifyContent: "space-between",
        alignItems: "center",
        flexWrap: "wrap",
        gap: "12px",
        minWidth: 0,
      }}
    >
      <div style={{ minWidth: 0, flex: "1 1 280px" }}>
        <div style={{ fontWeight: 700, fontSize: "15px", color: titleColor, overflowWrap: "anywhere" }}>
          {user
            ? isAr
              ? `حساب موثّق: @${user.username}`
              : `Verified Account: @${user.username}`
            : isAr
              ? "حالة الجلسة: وضع استعراض / غير موثّق"
              : "Session Status: Preview / Unverified"}
        </div>
        <div style={{ fontSize: "13px", color: descColor, marginTop: "4px", lineHeight: 1.55 }}>
          {sdkReady
            ? isAr
              ? "Pi SDK متاح داخل Pi Browser — تتم المصادقة وتأكيدها عبر السيرفر."
              : "Pi SDK detected inside Pi Browser — authentication is verified via backend."
            : isAr
              ? "يمكنك تجربة جميع أدوات الحماية الآن، أو فتح التطبيق داخل Pi Browser لتوثيق الهوية."
              : "Explore all security tools now, or open inside Pi Browser to verify your Pi account."}
        </div>
        {statusMessage && (
          <div
            style={{
              fontSize: "13px",
              color: isDark ? "#34d399" : "#047857",
              marginTop: "6px",
              fontWeight: 600,
              overflowWrap: "anywhere",
            }}
          >
            {statusMessage}
          </div>
        )}
        {error && (
          <div
            style={{
              fontSize: "13px",
              color: isDark ? "#f87171" : "#dc2626",
              marginTop: "6px",
              overflowWrap: "anywhere",
            }}
          >
            {error}
          </div>
        )}
      </div>

      <div style={{ display: "flex", gap: "8px", alignItems: "center", flexWrap: "wrap" }}>
        {!user ? (
          <button
            type="button"
            onClick={handlePiLogin}
            disabled={loading}
            style={{
              minHeight: "42px",
              padding: "10px 16px",
              borderRadius: "10px",
              border: "none",
              backgroundColor: isDark ? "#38bdf8" : "#4f46e5",
              color: isDark ? "#06101d" : "#ffffff",
              fontWeight: 700,
              fontSize: "13px",
              cursor: loading ? "not-allowed" : "pointer",
            }}
          >
            {loading
              ? isAr
                ? "جاري التحقق..."
                : "Verifying..."
              : isAr
                ? "توثيق الدخول عبر Pi"
                : "Verify with Pi"}
          </button>
        ) : (
          <button
            type="button"
            onClick={handleLogout}
            style={{
              minHeight: "42px",
              padding: "9px 14px",
              borderRadius: "10px",
              border: `1px solid ${boxBorder}`,
              backgroundColor: isDark ? "#131f38" : "#f8fafc",
              color: titleColor,
              fontWeight: 600,
              fontSize: "13px",
              cursor: "pointer",
            }}
          >
            {isAr ? "إنهاء الجلسة" : "End Session"}
          </button>
        )}
      </div>
    </section>
  );
}
