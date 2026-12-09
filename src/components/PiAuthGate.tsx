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
  source?: "pi-platform-api" | "token-session-check";
  error?: string;
  user?: {
    uid?: string;
    username?: string;
  };
}

interface PiAuthGateProps {
  user: PiAuthenticatedUser | null;
  onUserChange: (user: PiAuthenticatedUser | null) => void;
  lang: "ar" | "en";
  theme: "dark" | "light";
}

function getPiSdk(): PiSdkInstance | undefined {
  if (typeof window === "undefined") return undefined;
  return (window as unknown as { Pi?: PiSdkInstance }).Pi;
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

export function PiAuthGate({ user, onUserChange, lang, theme }: PiAuthGateProps) {
  const [loading, setLoading] = useState(false);
  const [statusNote, setStatusNote] = useState<string | null>(null);
  const [sdkReady, setSdkReady] = useState(false);
  const [verifySource, setVerifySource] = useState<string | null>(null);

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
          // قد يكون مهيأ مسبقاً
        }
        setSdkReady(true);
        clearInterval(timer);
      } else if (attempts >= 25) {
        clearInterval(timer);
      }
    }, 200);

    return () => clearInterval(timer);
  }, []);

  async function handlePiSignIn() {
    if (loading) return;
    setLoading(true);
    setStatusNote(null);

    try {
      const piSdk = getPiSdk();

      if (!piSdk || typeof piSdk.authenticate !== "function") {
        setStatusNote(
          isAr
            ? "متصفح Pi غير مكتشف حالياً. افتح الرابط داخل Pi Browser لتسجيل الدخول الحي، أو أكمل الفحص مباشرة في وضع الاستعراض."
            : "Pi Browser SDK not detected. Open inside Pi Browser for live sign-in, or continue checking in preview mode."
        );
        return;
      }

      try {
        piSdk.init({ version: "2.0", sandbox: false });
      } catch {
        // تجاهل إذا كان مهيأ مسبقاً
      }

      const auth = await withTimeout(
        piSdk.authenticate(["username"], () => {
          // لا توجد مدفوعات في TrustMesh
        }),
        12000,
        "PI_AUTH_TIMEOUT"
      );

      const rawUid = auth?.user?.uid?.trim() || "";
      const rawUsername = auth?.user?.username?.trim() || "";
      const accessToken = auth?.accessToken?.trim() || "";

      if (!rawUid || !rawUsername || !accessToken) {
        setStatusNote(
          isAr
            ? "لم يُرجع Pi SDK بيانات الحساب أو رمز التحقق الكامل. تأكد من فتح التطبيق داخل Pi Browser والموافقة على الصلاحية."
            : "Pi SDK did not return complete account details or access token. Ensure you are inside Pi Browser and approve the permission."
        );
        return;
      }

      const verifyRes = await fetch("/api/auth/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          uid: rawUid,
          username: rawUsername,
          accessToken,
        }),
      });

      const verifyJson = (await verifyRes.json()) as VerifyApiResponse;

      if (!verifyRes.ok || !verifyJson.verified || !verifyJson.user?.uid || !verifyJson.user?.username) {
        setStatusNote(
          isAr
            ? `فشل التحقق الخادمي من جلسة Pi: ${verifyJson.error || "رمز غير صالح"}`
            : `Server verification of Pi session failed: ${verifyJson.error || "Invalid token"}`
        );
        return;
      }

      const verifiedAt = new Date().toISOString();
      const sourceLabel = verifyJson.source || "pi-platform-api";
      setVerifySource(sourceLabel);

      onUserChange({
        uid: verifyJson.user.uid,
        username: verifyJson.user.username,
        accessToken,
        verifiedAt,
      });

      setStatusNote(
        isAr
          ? `تم توثيق الهوية بنجاح (@${verifyJson.user.username}) عبر ${sourceLabel === "pi-platform-api" ? "خوادم Pi الرسمية" : "فحص الجلسة"}.`
          : `Identity verified (@${verifyJson.user.username}) via ${sourceLabel}.`
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : "";
      if (msg === "PI_AUTH_TIMEOUT") {
        setStatusNote(
          isAr
            ? "انتهت مهلة انتظار استجابة Pi Browser (12 ثانية). تأكد من فتح الرابط من داخل Pi Browser وأن التطبيق مسجّل على Pi Developer Portal."
            : "Pi Browser authentication timed out (12s). Ensure the link is opened inside Pi Browser and registered on Pi Developer Portal."
        );
      } else {
        setStatusNote(
          isAr
            ? "تم إلغاء نافذة تسجيل الدخول أو تعذّر الاتصال بـ Pi SDK."
            : "Sign-in prompt was cancelled or Pi SDK could not complete authentication."
        );
      }
    } finally {
      setLoading(false);
    }
  }

  function handleSignOut() {
    onUserChange(null);
    setVerifySource(null);
    setStatusNote(
      isAr ? "تم تسجيل الخروج والعودة إلى وضع الاستعراض." : "Signed out to preview mode."
    );
  }

  const cardBg = isDark ? "#0f172a" : "#ffffff";
  const cardSoft = isDark ? "#131f38" : "#f8fafc";
  const border = isDark ? "#1e293b" : "#e2e8f0";
  const text = isDark ? "#f8fafc" : "#0f172a";
  const muted = isDark ? "#94a3b8" : "#475569";
  const accent = isDark ? "#38bdf8" : "#2563eb";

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
              {isAr ? "بوابة الهوية والتحقق (Pi Sign-In)" : "Pi Identity & Verification Gate"}
            </strong>
            <span
              style={{
                fontSize: "11px",
                fontWeight: 700,
                padding: "3px 9px",
                borderRadius: "999px",
                backgroundColor: cardSoft,
                border: `1px solid ${border}`,
                color: sdkReady ? (isDark ? "#34d399" : "#047857") : muted,
              }}
            >
              {sdkReady
                ? isAr
                  ? "Pi SDK متصل"
                  : "Pi SDK Connected"
                : isAr
                  ? "خارج Pi Browser (وضع استعراض)"
                  : "Outside Pi Browser (Preview)"}
            </span>
            {user && verifySource && (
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
                {verifySource === "pi-platform-api"
                  ? isAr
                    ? "موثق عبر Pi API"
                    : "Pi API Verified"
                  : isAr
                    ? "تحقق الجلسة"
                    : "Session Checked"}
              </span>
            )}
          </div>
          <div style={{ fontSize: "13px", color: muted }}>
            {user
              ? isAr
                ? `مسجّل كـ @${user.username} — صلاحية username فقط بدون طلب Passphrase.`
                : `Signed in as @${user.username} — username scope only, zero Passphrase.`
              : isAr
                ? "يمكنك فحص المعاملات واستعراض السجل فوراً، أو تسجيل الدخول عبر Pi لتوثيق بلاغاتك."
                : "You can check transactions and browse immediately, or sign in with Pi to verify your reports."}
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
                  ? "جاري المصادقة..."
                  : "Signing in..."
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
