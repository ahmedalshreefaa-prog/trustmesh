"use client";

import React, { useEffect, useState } from "react";
import type { PiAuthenticatedUser } from "@/types/security";

interface PiSdkAuthResult {
  accessToken: string;
  user: {
    uid: string;
    username: string;
  };
}

interface PiWindowSdk {
  init?: (config: { version: string; sandbox?: boolean }) => void;
  authenticate: (
    scopes: string[],
    onIncompletePaymentFound?: (payment: unknown) => void
  ) => Promise<PiSdkAuthResult>;
}

declare global {
  interface Window {
    Pi?: PiWindowSdk;
  }
}

interface PiAuthGateProps {
  user: PiAuthenticatedUser | null;
  onUserChange: (user: PiAuthenticatedUser | null) => void;
  lang: "ar" | "en";
  theme: "dark" | "light";
}

export function PiAuthGate({ user, onUserChange, lang, theme }: PiAuthGateProps) {
  const [sdkReady, setSdkReady] = useState(false);
  const [loading, setLoading] = useState(false);
  const [statusNote, setStatusNote] = useState<string | null>(null);

  const isAr = lang === "ar";
  const isDark = theme === "dark";

  useEffect(() => {
    let active = true;

    function detectAndInitSdk() {
      if (typeof window === "undefined") return false;
      if (window.Pi && typeof window.Pi.authenticate === "function") {
        try {
          window.Pi.init?.({
            version: "2.0",
            sandbox: process.env.NEXT_PUBLIC_PI_SANDBOX === "true",
          });
        } catch {
          // تجاهل في حال تهيئة سابقة
        }
        if (active) setSdkReady(true);
        return true;
      }
      return false;
    }

    if (!detectAndInitSdk()) {
      const interval = setInterval(() => {
        if (detectAndInitSdk()) {
          clearInterval(interval);
        }
      }, 600);
      const timeout = setTimeout(() => clearInterval(interval), 6000);
      return () => {
        active = false;
        clearInterval(interval);
        clearTimeout(timeout);
      };
    }

    return () => {
      active = false;
    };
  }, []);

  async function handlePiSignIn() {
    setLoading(true);
    setStatusNote(null);

    try {
      if (!window.Pi || typeof window.Pi.authenticate !== "function") {
        setStatusNote(
          isAr
            ? "افتح التطبيق داخل Pi Browser لتفعيل مصادقة Pi Sign-In الرسمية. حالياً أنت في وضع الاستعراض الآمن."
            : "Open inside Pi Browser to activate official Pi Sign-In. You are currently in safe preview mode."
        );
        setLoading(false);
        return;
      }

      const authResult = await window.Pi.authenticate(["username"], () => {
        // معالجة أي دفعة غير مكتملة إن وُجدت دون تعليق الجلسة
      });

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
        setStatusNote(
          isAr
            ? "تعذر التحقق الخادمي من جلسة Pi — يرجى المحاولة مجدداً."
            : "Server verification of Pi session failed — please retry."
        );
        setLoading(false);
        return;
      }

      const verifiedData = (await verifyRes.json()) as {
        verified?: boolean;
        user?: { uid: string; username: string };
      };

      const finalUser: PiAuthenticatedUser = {
        uid: verifiedData.user?.uid || authResult.user.uid,
        username: verifiedData.user?.username || authResult.user.username,
        accessToken: authResult.accessToken,
        verifiedAt: new Date().toISOString(),
      };

      onUserChange(finalUser);
      setStatusNote(
        isAr
          ? `تم توثيق هوية @${finalUser.username} بنجاح عبر Pi SDK والخادم.`
          : `Verified @${finalUser.username} via Pi SDK & backend.`
      );
    } catch {
      setStatusNote(
        isAr
          ? "تم إلغاء تسجيل الدخول أو تعذر الاتصال بـ Pi SDK."
          : "Sign-in was cancelled or Pi SDK was unavailable."
      );
    } finally {
      setLoading(false);
    }
  }

  const cardStyle: React.CSSProperties = {
    backgroundColor: isDark ? "#0f172a" : "#ffffff",
    border: `1px solid ${isDark ? "#1e293b" : "#e2e8f0"}`,
    borderRadius: "16px",
    padding: "14px 16px",
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    flexWrap: "wrap",
    gap: "12px",
  };

  return (
    <section aria-label="Pi Identity Verification" style={cardStyle}>
      <div style={{ display: "grid", gap: "4px", minWidth: 0, flex: "1 1 260px" }}>
        <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
          <strong style={{ fontSize: "14px" }}>
            {isAr ? "توثيق الهوية عبر Pi Sign-In" : "Pi Sign-In Identity Verification"}
          </strong>
          <span
            style={{
              fontSize: "11px",
              fontWeight: 700,
              padding: "3px 9px",
              borderRadius: "999px",
              backgroundColor: user
                ? "rgba(16, 185, 129, 0.16)"
                : sdkReady
                  ? "rgba(56, 189, 248, 0.16)"
                  : "rgba(148, 163, 184, 0.16)",
              color: user
                ? isDark
                  ? "#34d399"
                  : "#047857"
                : sdkReady
                  ? isDark
                    ? "#38bdf8"
                    : "#1d4ed8"
                  : isDark
                    ? "#94a3b8"
                    : "#475569",
            }}
          >
            {user
              ? isAr
                ? "موثّق"
                : "Verified"
              : sdkReady
                ? isAr
                  ? "Pi SDK جاهز"
                  : "Pi SDK Ready"
                : isAr
                  ? "خارج Pi Browser"
                  : "External Browser"}
          </span>
        </div>

        <p
          style={{
            margin: 0,
            fontSize: "12px",
            color: isDark ? "#94a3b8" : "#475569",
            lineHeight: 1.5,
          }}
        >
          {user
            ? isAr
              ? `مسجل باسم @${user.username} — بلاغاتك تُسجّل بهوية موثّقة وتُحتسب كمبلّغ فريد.`
              : `Signed in as @${user.username} — reports are recorded with verified identity.`
            : isAr
              ? "يستخدم صلاحية username فقط لتوثيق البلاغات ومنع التلاعب — لا يُطلب أي Passphrase أبدًا."
              : "Uses username scope only to verify reports and prevent spam — never asks for a Passphrase."}
        </p>

        {statusNote && (
          <div
            style={{
              fontSize: "12px",
              fontWeight: 600,
              color: isDark ? "#7dd3fc" : "#1d4ed8",
              overflowWrap: "anywhere",
            }}
          >
            {statusNote}
          </div>
        )}
      </div>

      <div style={{ display: "flex", gap: "8px", alignItems: "center", flexWrap: "wrap" }}>
        {user ? (
          <button
            type="button"
            onClick={() => {
              onUserChange(null);
              setStatusNote(null);
            }}
            style={{
              minHeight: "40px",
              padding: "8px 14px",
              borderRadius: "10px",
              border: `1px solid ${isDark ? "#334155" : "#cbd5e1"}`,
              backgroundColor: "transparent",
              color: isDark ? "#f8fafc" : "#0f172a",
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
            onClick={() => void handlePiSignIn()}
            disabled={loading}
            style={{
              minHeight: "42px",
              padding: "9px 16px",
              borderRadius: "10px",
              border: "none",
              backgroundColor: isDark ? "#38bdf8" : "#2563eb",
              color: isDark ? "#06101d" : "#ffffff",
              fontSize: "13px",
              fontWeight: 700,
              cursor: loading ? "not-allowed" : "pointer",
            }}
          >
            {loading
              ? isAr
                ? "جاري التوثيق..."
                : "Verifying..."
              : isAr
                ? "تسجيل الدخول عبر Pi"
                : "Sign in with Pi"}
          </button>
        )}
      </div>
    </section>
  );
}
