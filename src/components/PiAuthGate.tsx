// Updated: 2026-12-10
"use client";

import React, { useCallback, useEffect, useState } from "react";
import type {
  CredibilityTier,
  PiAuthenticatedUser,
  ReporterProfileSummary,
} from "@/types/security";

interface PiAuthGateProps {
  user: PiAuthenticatedUser | null;
  onUserChange: (user: PiAuthenticatedUser | null) => void;
  onSdkEnvironmentChange?: (isPiBrowser: boolean) => void;
  myProfile?: ReporterProfileSummary | null;
  lang: "ar" | "en";
  theme: "dark" | "light";
}

declare global {
  interface Window {
    Pi?: {
      init: (config: { version: string; sandbox?: boolean }) => void;
      authenticate: (
        scopes: string[],
        onIncompletePaymentFound?: (payment: unknown) => void
      ) => Promise<{
        accessToken: string;
        user: { uid: string; username: string };
      }>;
    };
  }
}

function getTierBadgeLabel(
  tier: CredibilityTier | undefined,
  isAr: boolean
): { label: string; color: string; bg: string } {
  switch (tier) {
    case "verified_sentinel":
      return {
        label: isAr ? "حارس شبكة معتمد" : "Verified Sentinel",
        color: "#fbbf24",
        bg: "rgba(245, 158, 11, 0.16)",
      };
    case "trusted_guardian":
      return {
        label: isAr ? "مُبلِّغ موثوق" : "Trusted Guardian",
        color: "#34d399",
        bg: "rgba(16, 185, 129, 0.16)",
      };
    case "low_credibility":
      return {
        label: isAr ? "مصداقية منخفضة" : "Low Credibility",
        color: "#f87171",
        bg: "rgba(239, 68, 68, 0.16)",
      };
    default:
      return {
        label: isAr ? "رائد موثّق" : "Verified Pioneer",
        color: "#38bdf8",
        bg: "rgba(56, 189, 248, 0.16)",
      };
  }
}

export function PiAuthGate({
  user,
  onUserChange,
  onSdkEnvironmentChange,
  myProfile,
  lang,
  theme,
}: PiAuthGateProps) {
  const [sdkReady, setSdkReady] = useState<boolean>(false);
  const [isPiBrowser, setIsPiBrowser] = useState<boolean>(true);
  const [authenticating, setAuthenticating] = useState<boolean>(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const isAr = lang === "ar";
  const isDark = theme === "dark";

  useEffect(() => {
    let mounted = true;

    const initSdk = () => {
      if (typeof window === "undefined") return;
      if (window.Pi && typeof window.Pi.init === "function") {
        try {
          window.Pi.init({ version: "2.0", sandbox: false });
        } catch {
          // Ignore duplicate init
        }
        if (mounted) {
          setSdkReady(true);
          setIsPiBrowser(true);
          onSdkEnvironmentChange?.(true);
        }
        return true;
      }
      return false;
    };

    if (!initSdk()) {
      const existingScript = document.getElementById("pi-sdk-script");
      if (!existingScript) {
        const script = document.createElement("script");
        script.id = "pi-sdk-script";
        script.src = "https://sdk.minepi.com/pi-sdk.js";
        script.async = true;
        script.onload = () => {
          initSdk();
        };
        document.head.appendChild(script);
      }

      const timer = setTimeout(() => {
        if (mounted && !window.Pi) {
          setIsPiBrowser(false);
          onSdkEnvironmentChange?.(false);
        }
      }, 2200);

      return () => {
        mounted = false;
        clearTimeout(timer);
      };
    }

    return () => {
      mounted = false;
    };
  }, [onSdkEnvironmentChange]);

  const handleConnectPi = useCallback(async () => {
    if (!window.Pi) {
      setAuthError(
        isAr
          ? "افتح التطبيق داخل متصفح Pi الرسمي لربط حسابك وتفعيل البلاغات."
          : "Open inside official Pi Browser to connect your account and submit reports."
      );
      return;
    }

    setAuthenticating(true);
    setAuthError(null);

    try {
      const authResult = await window.Pi.authenticate(["username"], () => {});
      const verifyRes = await fetch("/api/auth/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          accessToken: authResult.accessToken,
          uid: authResult.user.uid,
          username: authResult.user.username,
        }),
      });

      if (!verifyRes.ok) {
        throw new Error("Verification failed");
      }

      onUserChange({
        uid: authResult.user.uid,
        username: authResult.user.username,
        accessToken: authResult.accessToken,
        verifiedAt: new Date().toISOString(),
      });
    } catch {
      setAuthError(
        isAr
          ? "تعذر إتمام ربط الحساب حالياً. تأكد من اتصالك وحاول مرة أخرى."
          : "Unable to complete account connection. Check your connection and try again."
      );
    } finally {
      setAuthenticating(false);
    }
  }, [isAr, onUserChange]);

  const cardBg = isDark ? "#0f172a" : "#ffffff";
  const borderCol = isDark ? "rgba(148,163,184,0.18)" : "rgba(15,23,42,0.1)";
  const textSub = isDark ? "#94a3b8" : "#475569";

  // Compact verified profile bar when signed in
  if (user) {
    const tierInfo = getTierBadgeLabel(myProfile?.tier, isAr);
    return (
      <div
        style={{
          background: cardBg,
          border: `1px solid ${borderCol}`,
          borderRadius: "14px",
          padding: "11px 14px",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: "10px",
          flexWrap: "wrap",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
          <div
            style={{
              width: "34px",
              height: "34px",
              borderRadius: "50%",
              background: "linear-gradient(135deg, #10b981, #059669)",
              color: "#fff",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontWeight: 800,
              fontSize: "14px",
            }}
          >
            {user.username.slice(0, 1).toUpperCase()}
          </div>
          <div>
            <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
              <span style={{ fontWeight: 800, fontSize: "13px" }}>
                @{user.username}
              </span>
              <span
                style={{
                  fontSize: "10px",
                  fontWeight: 700,
                  padding: "2px 7px",
                  borderRadius: "999px",
                  background: tierInfo.bg,
                  color: tierInfo.color,
                }}
              >
                {tierInfo.label}
              </span>
            </div>
            <div style={{ fontSize: "11px", color: textSub }}>
              {isAr
                ? `المُعرّف العام في البلاغات: ${myProfile?.alias || "مُعمّى لحماية خصوصيتك"}`
                : `Public Report Alias: ${myProfile?.alias || "Anonymized for privacy"}`}
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={() => onUserChange(null)}
          style={{
            padding: "6px 10px",
            borderRadius: "8px",
            border: `1px solid ${borderCol}`,
            background: "transparent",
            color: textSub,
            fontSize: "11px",
            fontWeight: 700,
            cursor: "pointer",
          }}
        >
          {isAr ? "تسجيل الخروج" : "Sign out"}
        </button>
      </div>
    );
  }

  return (
    <div
      style={{
        background: cardBg,
        border: `1px solid ${borderCol}`,
        borderRadius: "14px",
        padding: "13px 15px",
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        gap: "12px",
        flexWrap: "wrap",
      }}
    >
      <div style={{ flex: "1 1 210px" }}>
        <div style={{ fontWeight: 800, fontSize: "13px" }}>
          {isPiBrowser
            ? isAr
              ? "حساب Pi غير مربوط"
              : "Pi Account Not Connected"
            : isAr
              ? "وضع التصفح العام (قراءة وفحص)"
              : "Public Preview Mode (Scan & Browse)"}
        </div>
        <div style={{ fontSize: "11.5px", color: textSub, marginTop: "2px", lineHeight: 1.5 }}>
          {isPiBrowser
            ? isAr
              ? "اربط حسابك لتفعيل إرسال البلاغات الموثقة وتتبع مستوى مصداقيتك."
              : "Connect your Pioneer account to submit verified reports and track credibility."
            : isAr
              ? "يمكنك فحص المحافظ والروابط بحرية. لتقديم بلاغ، افتح التطبيق من متصفح Pi."
              : "You can scan wallets & links freely. Open in Pi Browser to file reports."}
        </div>
        {authError && (
          <div style={{ fontSize: "11px", color: "#f87171", marginTop: "4px" }}>
            {authError}
          </div>
        )}
      </div>

      {isPiBrowser && (
        <button
          type="button"
          disabled={!sdkReady || authenticating}
          onClick={handleConnectPi}
          style={{
            padding: "9px 14px",
            borderRadius: "10px",
            border: "none",
            background: "linear-gradient(135deg, #f59e0b, #d97706)",
            color: "#111827",
            fontWeight: 800,
            fontSize: "12px",
            cursor: authenticating ? "wait" : "pointer",
            opacity: !sdkReady || authenticating ? 0.7 : 1,
            whiteSpace: "nowrap",
          }}
        >
          {authenticating
            ? isAr
              ? "جاري الربط..."
              : "Connecting..."
            : isAr
              ? "ربط حساب Pi"
              : "Connect Pi"}
        </button>
      )}
    </div>
  );
}
