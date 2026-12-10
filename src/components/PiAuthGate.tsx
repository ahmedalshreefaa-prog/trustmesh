// Updated: 2026-12-10
"use client";

import React, { useEffect, useState } from "react";

export interface PiAuthenticatedSession {
  accessToken: string;
  uid: string;
  username: string;
}

interface PiAuthGateProps {
  isAr?: boolean;
  onAuthenticated: (session: PiAuthenticatedSession) => void;
  onContinueGuest?: () => void;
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
  isAr = true,
  onAuthenticated,
  onContinueGuest,
}: PiAuthGateProps) {
  const [sdkReady, setSdkReady] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    const existingPi = getPiSdk();
    if (existingPi) {
      try {
        existingPi.init({ version: "2.0", sandbox: false });
      } catch {
        // Ignore duplicate init warnings
      }
      setSdkReady(true);
      return;
    }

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
          setSdkReady(true);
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
        setSdkReady(true);
      }
    };
    script.onerror = () => {
      setSdkReady(false);
    };
    document.head.appendChild(script);
  }, []);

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

      onAuthenticated({ accessToken, uid, username });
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

  return (
    <div
      dir={isAr ? "rtl" : "ltr"}
      style={{
        border: "1px solid rgba(148, 163, 184, 0.25)",
        borderRadius: "16px",
        padding: "20px",
        background: "rgba(15, 23, 42, 0.72)",
        maxWidth: "520px",
        margin: "0 auto",
      }}
    >
      <h2 style={{ margin: "0 0 8px", fontSize: "18px", fontWeight: 700 }}>
        {isAr
          ? "تسجيل الدخول الآمن عبر Pi Network"
          : "Zero-Passphrase Pi Network Sign-In"}
      </h2>
      <p style={{ margin: "0 0 16px", fontSize: "13px", opacity: 0.88 }}>
        {isAr
          ? "لن يُطلب منك إدخال عبارة المرور (24 كلمة) أو أي مفاتيح خاصة نهائياً. يتم التحقق عبر Pi SDK الرسمي."
          : "Your 24-word passphrase or private keys will never be requested. Authentication runs via the official Pi SDK."}
      </p>

      <div style={{ display: "flex", gap: "10px", flexWrap: "wrap" }}>
        <button
          type="button"
          onClick={handlePiSignIn}
          disabled={loading}
          style={{
            flex: "1 1 200px",
            padding: "11px 16px",
            borderRadius: "10px",
            border: "none",
            fontWeight: 700,
            fontSize: "14px",
            cursor: loading ? "not-allowed" : "pointer",
            background: "#eab308",
            color: "#0f172a",
          }}
        >
          {loading
            ? isAr
              ? "جاري التحقق..."
              : "Authenticating..."
            : isAr
              ? "دخول عبر Pi Network"
              : "Sign in with Pi"}
        </button>

        {onContinueGuest && (
          <button
            type="button"
            onClick={onContinueGuest}
            style={{
              padding: "11px 14px",
              borderRadius: "10px",
              border: "1px solid rgba(148, 163, 184, 0.35)",
              background: "transparent",
              color: "inherit",
              fontSize: "13px",
              cursor: "pointer",
            }}
          >
            {isAr ? "تصفح كزائر (فحص فقط)" : "Browse as Guest (Scan Only)"}
          </button>
        )}
      </div>

      {!sdkReady && (
        <div style={{ marginTop: "10px", fontSize: "12px", opacity: 0.75 }}>
          {isAr
            ? "ملاحظة: في المتصفح العادي خارج Pi Browser يعمل وضع الفحص العام، بينما الدخول الكامل يتم داخل Pi Browser."
            : "Note: Outside Pi Browser, public scanning works while full Pi Sign-In runs inside Pi Browser."}
        </div>
      )}

      {errorMsg && (
        <div
          style={{
            marginTop: "12px",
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
    </div>
  );
}

export default PiAuthGate;
