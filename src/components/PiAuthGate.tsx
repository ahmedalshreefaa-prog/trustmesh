// Updated: 2026-12-12
"use client";

import React, { useEffect, useState } from "react";
import type { PiAuthenticatedUser, ReporterProfileSummary } from "@/types/security";

export interface PiAuthGateProps {
  user?: PiAuthenticatedUser | null;
  onUserChange?: React.Dispatch<React.SetStateAction<PiAuthenticatedUser | null>>;
  onSdkEnvironmentChange?: (inPiBrowser: boolean) => void;
  myProfile?: ReporterProfileSummary | null;
  lang?: string;
  theme?: string;
}

interface PiSdkInstance {
  init: (config: { version: string; sandbox?: boolean }) => void;
  authenticate: (
    scopes: string[],
    onIncompletePaymentFound: (payment: unknown) => void
  ) => Promise<{ accessToken: string; user: { uid: string; username: string } }>;
}

function getPiSdk(): PiSdkInstance | undefined {
  if (typeof window === "undefined") return undefined;
  return (window as unknown as { Pi?: PiSdkInstance }).Pi;
}

export function PiAuthGate({
  user = null,
  onUserChange,
  onSdkEnvironmentChange,
  myProfile = null,
  lang = "en",
  theme = "dark",
}: PiAuthGateProps) {
  const isAr = !String(lang).toLowerCase().startsWith("en");
  const isDark = theme === "dark";

  const [inPiBrowser, setInPiBrowser] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    const ua = typeof navigator !== "undefined" ? navigator.userAgent : "";
    const host = typeof window !== "undefined" ? window.location.hostname : "";
    const detected = /PiBrowser/i.test(ua) || host.endsWith(".pinet.com");
    setInPiBrowser(detected);
    if (onSdkEnvironmentChange) onSdkEnvironmentChange(detected);

    const pi = getPiSdk();
    if (pi) {
      try {
        pi.init({ version: "2.0", sandbox: false });
      } catch (e) {
        console.error("Pi.init error:", e);
      }
    }
  }, [onSdkEnvironmentChange]);

  async function handlePiSignIn() {
    setErrorMsg(null);
    const pi = getPiSdk();

    if (!pi || typeof pi.authenticate !== "function") {
      setErrorMsg(
        isAr
          ? "يرجى فتح التطبيق عبر رابط PiNet داخل متصفح Pi (trustmesh4419.pinet.com)."
          : "Please open this app via PiNet inside Pi Browser (trustmesh4419.pinet.com)."
      );
      return;
    }

    setLoading(true);
    try {
      pi.init({ version: "2.0", sandbox: false });

      const authResult = await pi.authenticate(["username"], (incompletePayment) => {
        console.warn("Incomplete payment found:", incompletePayment);
      });

      if (authResult?.accessToken && authResult?.user) {
        localStorage.setItem("pi_access_token", authResult.accessToken);
        localStorage.setItem("pi_user_uid", authResult.user.uid);
        localStorage.setItem("pi_user_username", authResult.user.username);

        if (onUserChange) {
          onUserChange({
            uid: authResult.user.uid,
            username: authResult.user.username,
            accessToken: authResult.accessToken,
          });
        }
      }
    } catch (err: any) {
      console.error("Pi.authenticate Error:", err);
      const exactError =
        typeof err === "string" ? err : err?.message || "Authentication failed";
      setErrorMsg(isAr ? `تعذر تسجيل الدخول: ${exactError}` : `Sign-in failed: ${exactError}`);
    } finally {
      setLoading(false);
    }
  }

  function handleSignOut() {
    setErrorMsg(null);
    if (typeof window !== "undefined") {
      localStorage.removeItem("pi_access_token");
      localStorage.removeItem("pi_user_uid");
      localStorage.removeItem("pi_user_username");
    }
    if (onUserChange) onUserChange(null);
  }

  return (
    <div
      dir={isAr ? "rtl" : "ltr"}
      className="bento-card"
      style={{
        display: "grid",
        gap: "12px",
        borderColor: isDark ? "var(--border-light)" : "#E2E8F0",
        background: isDark ? "var(--bg-surface)" : "#FFFFFF",
      }}
    >
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          gap: "12px",
          flexWrap: "wrap",
        }}
      >
        <div>
          <h3 style={{ margin: "0 0 4px", fontSize: "16px", fontWeight: 800 }}>
            {user
              ? isAr
                ? `مرحباً، @${user.username}`
                : `Connected as @${user.username}`
              : isAr
                ? "حساب Pi Network (بدون عبارة مرور)"
                : "Pi Network Account (Zero-Passphrase)"}
          </h3>
          <p style={{ margin: 0, fontSize: "12.5px", color: "var(--text-secondary)" }}>
            {user
              ? isAr
                ? `هوية موثقة عبر Pi SDK • ${
                    myProfile
                      ? `${myProfile.alias} (الموثوقية: ${myProfile.credibilityScore}/100)`
                      : "جاهز لتقديم البلاغات"
                  }`
                : `Verified via Pi SDK • ${
                    myProfile
                      ? `${myProfile.alias} (Credibility: ${myProfile.credibilityScore}/100)`
                      : "Ready to submit reports"
                  }`
              : isAr
                ? "سجّل دخولك عبر Pi SDK لتقديم البلاغات وإدارة سجل موثوقيتك دون إدخال عبارة المرور أبداً."
                : "Sign in with Pi SDK to file reports and track credibility without ever entering your passphrase."}
          </p>
        </div>

        <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
          <span
            style={{
              fontSize: "11px",
              padding: "4px 10px",
              borderRadius: "999px",
              background: inPiBrowser ? "rgba(0, 230, 118, 0.15)" : "rgba(255, 179, 0, 0.15)",
              border: `1px solid ${inPiBrowser ? "var(--color-safe)" : "var(--color-warning)"}`,
              color: inPiBrowser ? "var(--color-safe)" : "var(--color-warning)",
              fontWeight: 700,
            }}
          >
            {inPiBrowser ? "Pi Browser" : isAr ? "متصفح خارجي" : "External Browser"}
          </span>

          {user ? (
            <button
              type="button"
              onClick={handleSignOut}
              style={{
                padding: "8px 14px",
                borderRadius: "10px",
                border: "1px solid var(--color-danger)",
                background: "rgba(255, 61, 0, 0.1)",
                color: "var(--color-danger)",
                fontWeight: 700,
                fontSize: "12px",
                cursor: "pointer",
              }}
            >
              {isAr ? "تسجيل خروج" : "Sign Out"}
            </button>
          ) : (
            <button
              type="button"
              onClick={handlePiSignIn}
              disabled={loading}
              className="btn-primary"
              style={{
                padding: "8px 16px",
                borderRadius: "10px",
                fontSize: "13px",
                boxShadow: "none",
              }}
            >
              {loading
                ? isAr
                  ? "جاري التحقق..."
                  : "Signing in..."
                : isAr
                  ? "دخول عبر Pi"
                  : "Sign in with Pi"}
            </button>
          )}
        </div>
      </div>

      {errorMsg && (
        <div
          style={{
            padding: "10px 12px",
            borderRadius: "10px",
            background: "rgba(255, 61, 0, 0.1)",
            border: "1px solid var(--color-danger)",
            color: "var(--color-danger)",
            fontSize: "12.5px",
            fontWeight: 600,
          }}
        >
          {errorMsg}
        </div>
      )}
    </div>
  );
}

export default PiAuthGate;
