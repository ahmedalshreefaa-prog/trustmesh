// Updated: 2026-12-10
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
    onIncompletePaymentFound?: (payment: unknown) => void
  ) => Promise<{
    accessToken?: string;
    user?: {
      uid?: string;
      username?: string;
    };
  }>;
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
  lang = "ar",
  theme = "dark",
}: PiAuthGateProps) {
  const isAr = !String(lang).toLowerCase().startsWith("en");
  const isLight = String(theme).toLowerCase() === "light";

  const [inPiBrowser, setInPiBrowser] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    // 1. استرجاع الجلسة السابقة (Auto-Login) لو المستخدم عمل Refresh
    if (typeof window !== "undefined" && onUserChange) {
      const storedToken = localStorage.getItem("pi_access_token");
      const storedUid = localStorage.getItem("pi_user_uid");
      const storedUsername = localStorage.getItem("pi_user_username");
      
      if (storedToken && storedUid && storedUsername) {
        onUserChange({ uid: storedUid, username: storedUsername, accessToken: storedToken });
      }
    }

    // 2. تحميل Pi SDK
    const notifyEnv = (detected: boolean) => {
      setInPiBrowser(detected);
      if (onSdkEnvironmentChange) {
        onSdkEnvironmentChange(detected);
      }
    };

    const existingPi = getPiSdk();
    if (existingPi) {
      try {
        existingPi.init({ version: "2.0", sandbox: false });
      } catch {
        // Ignore duplicate init warnings
      }
      notifyEnv(true);
      return;
    }

    const ua = typeof navigator !== "undefined" ? navigator.userAgent : "";
    const uaLooksLikePi = /PiBrowser/i.test(ua);
    notifyEnv(uaLooksLikePi);

    const scriptId = "pi-sdk-script";
    const existingScript = document.getElementById(
      scriptId
    ) as HTMLScriptElement | null;

    if (existingScript) {
      existingScript.addEventListener("load", () => {
        const pi = getPiSdk();
        if (pi) {
          try {
            pi.init({ version: "2.0", sandbox: false });
          } catch {
            // Ignore duplicate init warnings
          }
          notifyEnv(true);
        }
      });
      return;
    }

    const script = document.createElement("script");
    script.id = scriptId;
    script.src = "https://sdk.minepi.com/pi-sdk.js";
    script.async = true;
    script.onload = () => {
      const pi = getPiSdk();
      if (pi) {
        try {
          pi.init({ version: "2.0", sandbox: false });
        } catch {
          // Ignore duplicate init warnings
        }
        notifyEnv(true);
      }
    };
    script.onerror = () => {
      notifyEnv(false);
    };
    document.head.appendChild(script);
  }, [onSdkEnvironmentChange, onUserChange]);

  async function handlePiSignIn() {
    setErrorMsg(null);
    const pi = getPiSdk();

    if (!pi) {
      setErrorMsg(
        isAr
          ? "يرجى فتح التطبيق داخل متصفح Pi (Pi Browser) لإتمام تسجيل الدخول عبر Pi Network."
          : "Please open this app inside Pi Browser to sign in with Pi Network."
      );
      return;
    }

    setLoading(true);
    try {
      pi.init({ version: "2.0", sandbox: false });
      const auth = await pi.authenticate(["username"], () => {});
      const accessToken = String(auth?.accessToken || "");
      const uid = String(auth?.user?.uid || "");
      const username = String(auth?.user?.username || "pioneer");

      if (!accessToken || !uid) {
        throw new Error("Missing Pi authentication token or user ID.");
      }

      // حفظ التوكن في المتصفح عشان الـ API والـ Components تقدر تستخدمه
      if (typeof window !== "undefined") {
        localStorage.setItem("pi_access_token", accessToken);
        localStorage.setItem("pi_user_uid", uid);
        localStorage.setItem("pi_user_username", username);
      }

      if (onUserChange) {
        onUserChange({
          uid,
          username,
          accessToken,
        });
      }
    } catch {
      setErrorMsg(
        isAr
          ? "تعذر إتمام تسجيل الدخول عبر Pi Network. تأكد من الموافقة على الصلاحيات داخل Pi Browser."
          : "Unable to complete Pi Sign-In. Please approve permissions inside Pi Browser."
      );
    } finally {
      setLoading(false);
    }
  }

  function handleSignOut() {
    setErrorMsg(null);
    
    // مسح التوكن من المتصفح عند تسجيل الخروج
    if (typeof window !== "undefined") {
      localStorage.removeItem("pi_access_token");
      localStorage.removeItem("pi_user_uid");
      localStorage.removeItem("pi_user_username");
    }

    if (onUserChange) {
      onUserChange(null);
    }
  }

  return (
    <div
      dir={isAr ? "rtl" : "ltr"}
      style={{
        border: isLight
          ? "1px solid rgba(15, 23, 42, 0.14)"
          : "1px solid rgba(148, 163, 184, 0.25)",
        borderRadius: "16px",
        padding: "18px",
        background: isLight
          ? "rgba(255, 255, 255, 0.92)"
          : "rgba(15, 23, 42, 0.72)",
        color: isLight ? "#0f172a" : "#f8fafc",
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
          <h3 style={{ margin: "0 0 4px", fontSize: "16px", fontWeight: 700 }}>
            {user
              ? isAr
                ? `مرحباً، @${user.username}`
                : `Connected as @${user.username}`
              : isAr
                ? "حساب Pi Network (بدون عبارة مرور)"
                : "Pi Network Account (Zero-Passphrase)"}
          </h3>
          <p style={{ margin: 0, fontSize: "12px", opacity: 0.82 }}>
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
              background: inPiBrowser
                ? "rgba(34, 197, 94, 0.16)"
                : "rgba(234, 179, 8, 0.16)",
              border: inPiBrowser
                ? "1px solid rgba(34, 197, 94, 0.4)"
                : "1px solid rgba(234, 179, 8, 0.4)",
              fontWeight: 600,
            }}
          >
            {inPiBrowser
              ? isAr
                ? "Pi Browser"
                : "Pi Browser"
              : isAr
                ? "متصفح خارجي"
                : "External Browser"}
          </span>

          {user ? (
            <button
              type="button"
              onClick={handleSignOut}
              style={{
                padding: "8px 14px",
                borderRadius: "10px",
                border: "1px solid rgba(239, 68, 68, 0.45)",
                background: "rgba(239, 68, 68, 0.14)",
                color: isLight ? "#991b1b" : "#fecaca",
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
              style={{
                padding: "9px 16px",
                borderRadius: "10px",
                border: "none",
                background: "#eab308",
                color: "#0f172a",
                fontWeight: 700,
                fontSize: "13px",
                cursor: loading ? "not-allowed" : "pointer",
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
            marginTop: "10px",
            padding: "10px 12px",
            borderRadius: "10px",
            background: "rgba(239, 68, 68, 0.16)",
            border: "1px solid rgba(239, 68, 68, 0.45)",
            fontSize: "12px",
          }}
        >
          {errorMsg}
        </div>
      )}
    </div>
  );
}

export default PiAuthGate;
