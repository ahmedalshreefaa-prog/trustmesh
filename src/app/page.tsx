"use client";

import React, { useState } from "react";
import { PiAuthGate } from "@/components/PiAuthGate";
import { ThreatScanner } from "@/components/ThreatScanner";
import { MemoGuardian } from "@/components/MemoGuardian";
import { TheftEvidenceBuilder } from "@/components/TheftEvidenceBuilder";
import { SecurityMicroChecks } from "@/components/SecurityMicroChecks";
import type { PiAuthenticatedUser } from "@/types/security";

export default function HomePage() {
  const [user, setUser] = useState<PiAuthenticatedUser | null>(null);

  return (
    <main
      style={{
        maxWidth: "960px",
        margin: "0 auto",
        padding: "24px 16px 48px",
        display: "flex",
        flexDirection: "column",
        gap: "18px",
      }}
    >
      <header
        style={{
          border: "1px solid #e5e7eb",
          borderRadius: "14px",
          padding: "20px",
          backgroundColor: "#ffffff",
        }}
      >
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: "8px",
          }}
        >
          <h1 style={{ margin: 0, fontSize: "24px", color: "#111827" }}>
            TrustMesh — أداة الأمان وحماية الرواد على Pi Network
          </h1>
          <span
            style={{
              fontSize: "12px",
              fontWeight: 600,
              padding: "4px 10px",
              borderRadius: "999px",
              backgroundColor: "#eef2ff",
              color: "#3730a3",
            }}
          >
            Next.js + TypeScript MVP
          </span>
        </div>

        <p style={{ margin: "8px 0 0", color: "#4b5563", fontSize: "14.5px", lineHeight: 1.6 }}>
          منصة أمنية عملية لفحص الروابط والمحافظ فورًا، ورصد معاملات الـ Memo المشبوهة، وتوثيق تقارير
          الأدلة، ومراجعة الفحوصات الأمنية السريعة — دون طلب أي Passphrase أو تحويل خارج Pi Browser.
        </p>
      </header>

      <PiAuthGate user={user} onUserChange={setUser} />

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))",
          gap: "18px",
        }}
      >
        <ThreatScanner />
        <MemoGuardian />
      </div>

      <TheftEvidenceBuilder user={user} />

      <SecurityMicroChecks />
    </main>
  );
}
