"use client";

import React, { useEffect, useState } from "react";
import type { PiAuthenticatedUser } from "@/types/security";

interface PiAuthResult {
  accessToken?: string;
  user?: {
    uid?: string;
    username?: string;
  };
}

interface PiSdkInstance {
  init: (config: { version: string; sandbox?: boolean }) => void;
  authenticate: (
    scopes: string[],
    onIncompletePaymentFound: (payment: unknown) => void
  ) => Promise<PiAuthResult>;
}

interface VerifyApiResponse {
  verified?: boolean;
  source?: "pi-platform-api";
  error?: string;
  user?: {
    uid?: string;
    username?: string;
  };
}

interface PiAuthGateProps {
  user: PiAuthenticatedUser | null;
  onUserChange: (user: PiAuthenticatedUser | null) => void;
  onSdkEnvironmentChange?: (isPiBrowser: boolean) => void;
  lang: "ar" | "en";
  theme: "dark" | "light";
}

function getPiSdk(): PiSdkInstance | undefined {
  if (typeof window === "undefined") return undefined;
  return (window as unknown as { Pi?: PiSdkInstance }).Pi;
}

function isPiUserAgent(): boolean {
  if (typeof navigator === "undefined") return false;
  return /pibrowser|pi\s*browser/i.test(navigator.userAgent || "");
}

function withTimeout<T>(promise: Promise<T>, ms: number, timeoutMessage: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(timeoutMessage)), ms);
    promise
      .then((val) => {
        clearTimeout(timer);
        resolve(val);
      })
      .catch((err) => {
        clearTimeout(timer);
        reject(err);
      });
  });
}

export function PiAuthGate({
  user,
  onUserChange,
  onSdkEnvironmentChange,
  lang,
  theme,
}: PiAuthGateProps) {
  const [loading, setLoading] = useState(false);
  const [checkingEnv, setCheckingEnv] = useState(true);
  const [sdkReady, setSdkReady] = useState(false);
  const [statusNote, setStatusNote] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);

  const isAr = lang === "ar";
  const isDark = theme === "dark";

  useEffect(() => {
    let attempts = 0;
    const timer = setInterval(() => {
      attempts += 1;
      const piSdk = getPiSdk();

      if (piSdk && typeof piSdk.authenticate === "function") {
        try {
          piSdk.init({ version: "2.0", sandbox: false });
        } catch {
          // مهيأ مسبقاً
        }
        setSdkReady(true);
        setCheckingEnv(false);
        onSdkEnvironmentChange?.(true);
        clearInterval(timer);
      } else if (attempts >= 20) {
        setSdkReady(false);
        setCheckingEnv(false);
        onSdkEnvironmentChange?.(false);
        clearInterval(timer);
      }
    }, 200);

    return () => clearInterval(timer);
  }, [onSdkEnvironmentChange]);

  async function handlePiSignIn() {
    if (loading) return;
    setLoading(true);
    setStatusNote(null);

    try {
      const piSdk = getPiSdk();
      if (!piSdk || typeof piSdk.authenticate !== "function") {
        setStatusNote(
          isAr
            ? "هذا التطبيق مخصص للعمل داخل Pi Browser فقط. افتح الرابط داخل Pi Browser للمتابعة."
            : "This application operates exclusively inside Pi Browser. Open this link inside Pi Browser to continue."
        );
        return;
      }

      try {
        piSdk.init({ version: "2.0", sandbox: false });
      } catch {
        // مهيأ مسبقاً
      }

      const auth = await withTimeout(
        piSdk.authenticate(["username"], () => {
          // لا توجد مدفوعات في TrustMesh
        }),
        12000,
        "PI_AUTH_TIMEOUT"
      );

      const accessToken = auth?.accessToken?.trim() || "";
      if (!accessToken) {
        setStatusNote(
          isAr
            ? "لم يصدر Pi Browser رمز تحقق (accessToken). تأكد من الموافقة على صلاحية username."
            : "Pi Browser did not return an accessToken. Ensure you approve the username permission."
        );
        return;
      }

      const verifyRes = await fetch("/api/auth/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ accessToken }),
      });

      const verifyJson = (await verifyRes.json()) as VerifyApiResponse;

      if (
        !verifyRes.ok ||
        !verifyJson.verified ||
        !verifyJson.user?.uid ||
        !verifyJson.user?.username
      ) {
        onUserChange(null);
        setStatusNote(
          isAr
            ? `فشل التحقق الرسمي من خوادم Pi: ${verifyJson.error || "جلسة غير صالحة"}`
            : `Official Pi platform verification failed: ${verifyJson.error || "Invalid session"}`
        );
        return;
      }

      onUserChange({
        uid: verifyJson.user.uid,
        username: verifyJson.user.username,
        accessToken,
        verifiedAt: new Date().toISOString(),
      });

      setStatusNote(
        isAr
          ? `تم التوثيق الرسمي عبر خوادم Pi (@${verifyJson.user.username}).`
          : `Officially verified via Pi Platform API (@${verifyJson.user.username}).`
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : "";
      if (msg === "PI_AUTH_TIMEOUT") {
        setStatusNote(
          isAr
            ? "انتهت مهلة انتظار استجابة Pi Browser (12 ثانية). تأكد من تسجيل الدومين على Pi Developer Portal."
            : "Pi Browser authentication timed out (12s). Ensure your domain is registered on Pi Developer Portal."
        );
      } else {
        setStatusNote(
          isAr
            ? "تم إلغاء المصادقة أو تعذّر إتمامها داخل Pi Browser."
            : "Authentication was cancelled or could not complete inside Pi Browser."
        );
      }
    } finally {
      setLoading(false);
    }
  }

  async function handleCopyAppUrl() {
    if (typeof window === "undefined") return;
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2500);
    } catch {
      // تجاهل
    }
  }

  function handleSignOut() {
    onUserChange(null);
    setStatusNote(
      isAr ? "تم تسجيل الخروج من الجلسة." : "Signed out of session."
    );
  }

  const cardBg = isDark ? "#0f172a" : "#ffffff";
  const cardSoft = isDark ? "#131f38" : "#f8fafc";
  const border = isDark ? "#1e293b" : "#e2e8f0";
  const text = isDark ? "#f8fafc" : "#0f172a";
  const muted = isDark ? "#94a3b8" : "#475569";
  const accent = isDark ? "#38bdf8" : "#2563eb";

  if (checkingEnv) {
    return (
      <section
        style={{
          backgroundColor: cardBg,
          border: `1px solid ${border}`,
          borderRadius: "16px",
          padding: "18px",
          fontSize: "13px",
          color: muted,
        }}
      >
        {isAr
          ? "جاري التحقق من بيئة Pi Browser وتهيئة Pi SDK..."
          : "Verifying Pi Browser environment and initializing Pi SDK..."}
      </section>
    );
  }

  if (!sdkReady) {
    return (
      <section
        style={{
          backgroundColor: cardBg,
          border: "1px solid rgba(239, 68, 68, 0.45)",
          borderRadius: "16px",
          padding: "20px",
          display: "grid",
          gap: "12px",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
          <span
            style={{
              fontSize: "11px",
              fontWeight: 700,
              padding: "4px 10px",
              borderRadius: "999px",
              backgroundColor: "rgba(239, 68, 68, 0.16)",
              color: isDark ? "#f87171" : "#b91c1c",
            }}
          >
            {isAr ? "مقيد بمتصفح Pi Browser فقط" : "Pi Browser Exclusive"}
          </span>
          <strong style={{ fontSize: "16px", color: text }}>
            {isAr
              ? "الوصول من المتصفحات الخارجية محظور"
              : "External Browser Access Blocked"}
          </strong>
        </div>

        <p style={{ margin: 0, fontSize: "13px", color: muted, lineHeight: 1.7 }}>
          {isPiUserAgent()
            ? isAr
              ? "تم رصد Pi Browser ولكن Pi SDK لم يكتمل تحميله. أعد تحميل الصفحة داخل Pi Browser."
              : "Pi Browser detected, but Pi SDK did not finish loading. Please reload inside Pi Browser."
            : isAr
              ? "لضمان مصداقية الفحص ومنع البلاغات الوهمية، لا يعمل تطبيق TrustMesh خارج Pi Browser. انسخ الرابط وافتحه مباشرة داخل متصفح Pi Browser ثم سجّل الدخول بحسابك."
              : "To guarantee authentic checks and prevent spoofed reports, TrustMesh does not operate outside Pi Browser. Copy the URL, open it inside Pi Browser, and sign in with your Pi account."}
        </p>

        <div style={{ display: "flex", gap: "10px", flexWrap: "wrap" }}>
          <button
            type="button"
            onClick={() => void handleCopyAppUrl()}
            style={{
              minHeight: "42px",
              padding: "9px 16px",
              borderRadius: "10px",
              border: "none",
              backgroundColor: accent,
              color: isDark ? "#06101d" : "#ffffff",
              fontSize: "13px",
              fontWeight: 700,
              cursor: "pointer",
            }}
          >
            {copiedLink
              ? isAr
                ? "تم نسخ رابط التطبيق"
                : "App URL Copied"
              : isAr
                ? "نسخ الرابط لفتحه في Pi Browser"
                : "Copy URL for Pi Browser"}
          </button>
        </div>
      </section>
    );
  }

  return (
    <section
      style={{
        backgroundColor: cardBg,
        border: `1px solid ${border}`,
        borderRadius: "16px",
        padding: "16px 18px",
        display: "grid",
        gap: "10px",
      }}
    >
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: "12px",
        }}
      >
        <div style={{ display: "grid", gap: "4px" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
            <strong style={{ fontSize: "15px", color: text }}>
              {isAr ? "المصادقة الرسمية عبر Pi Browser" : "Official Pi Browser Authentication"}
            </strong>
            <span
              style={{
                fontSize: "11px",
                fontWeight: 700,
                padding: "3px 9px",
                borderRadius: "999px",
                backgroundColor: "rgba(16, 185, 129, 0.14)",
                color: isDark ? "#34d399" : "#047857",
              }}
            >
              {isAr ? "Pi Browser متصل" : "Pi Browser Connected"}
            </span>
          </div>
          <div style={{ fontSize: "13px", color: muted }}>
            {user
              ? isAr
                ? `حساب موثّق: @${user.username} — صلاحية username فقط بدون Passphrase.`
                : `Verified account: @${user.username} — username scope only, zero Passphrase.`
              : isAr
                ? "سجّل الدخول بحسابك في Pi لتفعيل أدوات الفحص وإرسال البلاغات الموثقة."
                : "Sign in with your Pi account to unlock live scanning and verified reporting."}
          </div>
        </div>

        <div style={{ display: "flex", gap: "8px", alignItems: "center", flexWrap: "wrap" }}>
          {user ? (
            <button
              type="button"
              onClick={handleSignOut}
              style={{
                minHeight: "40px",
                padding: "8px 14px",
                borderRadius: "10px",
                border: `1px solid ${border}`,
                backgroundColor: cardSoft,
                color: text,
                fontSize: "13px",
                fontWeight: 600,
                cursor: "pointer",
              }}
            >
              {isAr ? "تسجيل الخروج" : "Sign Out"}
            </button>
          ) : (
            <button
              type="button"
              disabled={loading}
              onClick={() => void handlePiSignIn()}
              style={{
                minHeight: "40px",
                padding: "8px 16px",
                borderRadius: "10px",
                border: "none",
                backgroundColor: accent,
                color: isDark ? "#06101d" : "#ffffff",
                fontSize: "13px",
                fontWeight: 700,
                cursor: loading ? "not-allowed" : "pointer",
              }}
            >
              {loading
                ? isAr
                  ? "جاري التحقق الرسمي..."
                  : "Verifying..."
                : isAr
                  ? "تسجيل الدخول عبر Pi"
                  : "Sign in with Pi"}
            </button>
          )}
        </div>
      </div>

      {statusNote && (
        <div
          style={{
            fontSize: "12px",
            color: muted,
            backgroundColor: cardSoft,
            border: `1px solid ${border}`,
            borderRadius: "10px",
            padding: "8px 12px",
          }}
        >
          {statusNote}
        </div>
      )}
    </section>
  );
}
