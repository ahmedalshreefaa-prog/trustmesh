// Updated: 2026-12-12
"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

export default function PiSignInCallbackPage() {
  const router = useRouter();
  const [status, setStatus] = useState<"verifying" | "success" | "error">("verifying");
  const [message, setMessage] = useState("Verifying Pi Network authentication...");

  useEffect(() => {
    async function processCallback() {
      try {
        const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ""));
        const queryParams = new URLSearchParams(window.location.search);

        const accessToken = hashParams.get("access_token") || queryParams.get("access_token");
        const returnedState = hashParams.get("state") || queryParams.get("state");
        const errorParam = hashParams.get("error") || queryParams.get("error");

        if (errorParam) throw new Error(`Pi OAuth Error: ${errorParam}`);
        if (!accessToken) throw new Error("Missing access token in callback URL.");

        const expectedState = sessionStorage.getItem("pi_oauth_state");
        if (expectedState && returnedState && expectedState !== returnedState) {
          throw new Error("Security state mismatch. Please try signing in again.");
        }

        const res = await fetch("https://api.minepi.com/v2/me", {
          headers: { Authorization: `Bearer ${accessToken}` },
        });

        if (!res.ok) throw new Error(`Failed to verify Pi user (${res.status})`);

        const userData = await res.json();
        if (!userData?.uid || !userData?.username) {
          throw new Error("Invalid user payload returned from Pi Network.");
        }

        localStorage.setItem("pi_access_token", accessToken);
        localStorage.setItem("pi_user_uid", userData.uid);
        localStorage.setItem("pi_user_username", userData.username);
        sessionStorage.removeItem("pi_oauth_state");

        setStatus("success");
        setMessage(`Welcome @${userData.username}! Redirecting to TrustMesh...`);

        setTimeout(() => {
          router.replace("/");
        }, 800);
      } catch (err: any) {
        console.error("Callback verification error:", err);
        setStatus("error");
        setMessage(err?.message || "Authentication failed during callback.");
      }
    }

    processCallback();
  }, [router]);

  return (
    <div style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", background: "#050505", color: "#f8fafc", padding: "24px", fontFamily: "system-ui" }}>
      <div style={{ maxWidth: "420px", width: "100%", padding: "28px", borderRadius: "16px", background: "#0F1115", border: "1px solid rgba(255,255,255,0.08)", textAlign: "center" }}>
        <h2 style={{ margin: "0 0 10px", fontSize: "18px", fontWeight: 800 }}>
          {status === "verifying" && "TrustMesh Security Gate"}
          {status === "success" && "Identity Verified"}
          {status === "error" && "Authentication Failed"}
        </h2>
        <p style={{ margin: "0 0 20px", fontSize: "13.5px", color: status === "error" ? "#ff5252" : "#94a3b8", lineHeight: 1.6 }}>
          {message}
        </p>
        {status === "error" && (
          <button type="button" onClick={() => router.replace("/")} style={{ padding: "10px 18px", borderRadius: "10px", border: "none", background: "#0066FF", color: "#fff", fontWeight: 700, cursor: "pointer" }}>
            Return to TrustMesh
          </button>
        )}
      </div>
    </div>
  );
}
