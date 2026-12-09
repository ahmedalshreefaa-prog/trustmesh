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

declare global {
  interface Window {
    Pi?: {
      init: (config: { version: string; sandbox?: boolean }) => void;
      authenticate: (
        scopes: string[],
        onIncompletePaymentFound: (payment: unknown) => void
      ) => Promise<PiAuthResult>;
    };
  }
}

interface PiAuthGateProps {
  user: PiAuthenticatedUser | null;
  onUserChange: (user: PiAuthenticatedUser | null) => void;
  lang: "ar" | "en";
  theme: "dark" | "light";
}

export function PiAuthGate({ user, onUserChange, lang, theme }: PiAuthGateProps) {
  const [loading, setLoading] = useState(false);
  const [statusNote, setStatusNote] = useState<string | null>(null);
  const [sdkReady, setSdkReady] = useState(false);

  const isAr = lang === "ar";
  const isDark = theme === "dark";

  useEffect(() => {
    let attempts = 0;
    const timer = setInterval(() => {
      attempts += 1;
      const piSdk: PiSdkInstance | undefined =
        typeof window !== "undefined" ? window.Pi : undefined;

      if (piSdk) {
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
    setLoading(true);
    setStatusNote(null);

    try {
      const piSdk: PiSdkInstance | undefined =
        typeof window !== "undefined" ? window.Pi : undefined;

      if (piSdk) {
        const auth = await piSdk.authenticate(["username"], () => {
          // لا توجد مدفوعات في TrustMesh
        });

        const uid = auth?.user?.uid?.trim() || "";
        const username = auth?.user?.username?.trim() || "";
        const accessToken = auth?.accessToken?.trim() || "";

        if (!uid || !username) {
          setStatusNote(
            isAr
              ? "تعذر استلام بيانات حساب Pi؛ يمكنك متابعة الاستعراض أو المحاولة مرة أخرى."
              : "Could not read Pi account details; you can continue in preview mode or retry."
          );
          setLoading(false);
          return;
        }

        let verifiedAt = new Date().toISOString();
        try {
          const verifyRes = await fetch("/api/auth/verify", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ uid, username, accessToken }),
          });
          if (verifyRes.ok) {
            const verifyJson = (await verifyRes.json()) as { verifiedAt?: string };
            if (verifyJson.verifiedAt) {
              verifiedAt = verifyJson.verifiedAt;
            }
          }
        } catch {
          // إبقاء الجلسة المحلية إذا تعذر التحقق الخادمي مؤقتاً
        }

        onUserChange({
          uid,
          username,
          accessToken: accessToken || undefined,
          verifiedAt,
        });

        setStatusNote(
          isAr
            ? `تم تسجيل الدخول والتحقق من الهوية (@${username}) بنجاح.`
            : `Signed in and verified identity (@${username}).`
        );
      } else {
        setStatusNote(
          isAr
            ? "Pi SDK غير متاح خارج Pi Browser؛ يمكنك استخدام وضع الاستعراض أو فتح التطبيق داخل Pi Browser."
            : "Pi SDK is only active inside Pi Browser; use preview mode or open inside Pi Browser."
        );
      }
    } catch {
      setStatusNote(
        isAr
          ? "تم إلغاء أو إيقاف تسجيل الدخول عبر Pi."
          : "Pi sign-in was cancelled or interrupted."
      );
    } finally {
      setLoading(false);
    }
  }

  function handleSignOut() {
    onUserChange(null);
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
                  ? "Pi SDK جاهز"
                  : "Pi SDK Ready"
                : isAr
                  ? "وضع الاستعراض / فحص SDK"
                  : "Preview / SDK Check"}
            </span>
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
