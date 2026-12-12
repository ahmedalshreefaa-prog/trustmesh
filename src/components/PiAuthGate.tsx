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
  lang = "en",
  theme = "dark",
}: PiAuthGateProps) {
  const isAr = !String(lang).toLowerCase().startsWith("en");
  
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

    // 2. تحميل وتهيئة Pi SDK (مرة واحدة فقط عند تحميل الصفحة)
    const notifyEnv = (detected: boolean) => {
      setInPiBrowser(detected);
      if (onSdkEnvironmentChange) {
        onSdkEnvironmentChange(detected);
      }
    };

    const existingPi = getPiSdk();
    if (existingPi) {
      try {
        // التهيئة الأولى والوحيدة - sandbox: false صراحةً لبيئة Mainnet
        existingPi.init({ version: "2.0", sandbox: false });
      } catch (e) {
        console.error("Pi.init error:", e);
      }
      notifyEnv(true);
      return;
    }

    const ua = typeof navigator !== "undefined" ? navigator.userAgent : "";
    const uaLooksLikePi = /PiBrowser/i.test(ua);
    notifyEnv(uaLooksLikePi);

    const scriptId = "pi-sdk-script";
    const existingScript = document.getElementById(scriptId) as HTMLScriptElement | null;

    if (existingScript) {
      existingScript.addEventListener("load", () => {
        const pi = getPiSdk();
        if (pi) {
          try {
            pi.init({ version: "2.0", sandbox: false });
          } catch (e) {
            console.error("Pi.init error:", e);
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
          // التهيئة عند اكتمال تحميل السكربت
          pi.init({ version: "2.0", sandbox: false });
        } catch (e) {
          console.error("Pi.init error:", e);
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
          ? "يرجى فتح التطبيق داخل متصفح Pi (Pi Browser) لإتمام تسجيل الدخول."
          : "Please open this app inside Pi Browser to sign in."
      );
      return;
    }

    setLoading(true);
    try {
      // تنظيف أي بيانات قديمة
      if (typeof window !== "undefined") {
        localStorage.removeItem("pi_access_token");
        localStorage.removeItem("pi_user_uid");
        localStorage.removeItem("pi_user_username");
      }

      // استدعاء المصادقة مباشرةً بدون إعادة تهيئة الـ SDK
      // مع تمرير onIncompletePaymentFound بشكل صحيح
      const auth = await pi.authenticate(
        ["username"],
        (incompletePayment) => {
          // هذه الدالة تُستدعى إذا وجدت دفعة غير مكتملة
          console.warn("Incomplete payment found during authentication:", incompletePayment);
          // يمكنك هنا إضافة منطق للتعامل مع الدفعة غير المكتملة، مثلاً:
          // - توجيه المستخدم لإكمال الدفعة
          // - أو تسجيلها للمراجعة
        }
      );

      const accessToken = String(auth?.accessToken || "");
      const uid = String(auth?.user?.uid || "");
      const username = String(auth?.user?.username || "pioneer");

      if (!accessToken || !uid) {
        throw new Error("Missing Pi authentication token or user ID from SDK response.");
      }

      // حفظ التوكن الجديد
      if (typeof window !== "undefined") {
        localStorage.setItem("pi_access_token", accessToken);
        localStorage.setItem("pi_user_uid", uid);
        localStorage.setItem("pi_user_username", username);
      }

      if (onUserChange) {
        onUserChange({ uid, username, accessToken });
      }
    } catch (err: any) {
      console.error("Pi Auth Error:", err);
      const exactError = err?.message || String(err) || "Unknown error";
      setErrorMsg(
        isAr ? `خطأ: ${exactError}` : `Error: ${exactError}`
      );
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

    if (onUserChange) {
      onUserChange(null);
    }
  }

  return (
    <div
      dir={isAr ? "rtl" : "ltr"}
      className="bento-card"
      style={{
        display: "grid",
        gap: "12px",
        borderColor: "var(--border-light)",
        background: "var(--bg-surface)"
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
          <h3 style={{ margin: "0 0 4px", fontSize: "16px", fontWeight: 800, color: "var(--text-primary)" }}>
            {user
              ? isAr
                ? `مرحباً، @${user.username}`
                : `Connected as @${user.username}`
              : isAr
                ? "حساب Pi Network"
                : "Pi Network Account"}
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
                ? "سجّل دخولك عبر Pi SDK لتقديم البلاغات وإدارة سجل موثوقيتك."
                : "Sign in with Pi SDK to file reports and track credibility."}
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
            {inPiBrowser ? "Pi Browser" : (isAr ? "متصفح خارجي" : "External Browser")}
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
                ? isAr ? "جاري التحقق..." : "Signing in..."
                : isAr ? "دخول عبر Pi" : "Sign in with Pi"}
            </button>
          )}
        </div>
      </div>

      {errorMsg && (
        <div
          style={{
            marginTop: "8px",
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
