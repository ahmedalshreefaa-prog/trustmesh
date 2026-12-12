// Updated: 2026-12-12
"use client";

import React, { useEffect, useState } from "react";

interface ConsentDisclaimerGateProps {
  lang: string;
  darkMode: boolean;
  forceOpen?: boolean;
  onCloseForce?: () => void;
}

const CONSENT_STORAGE_KEY = "trustmesh_consent_v1_accepted";

export function ConsentDisclaimerGate({
  lang,
  darkMode,
  forceOpen = false,
  onCloseForce,
}: ConsentDisclaimerGateProps) {
  const [needsConsent, setNeedsConsent] = useState<boolean>(false);
  const [checkedIndependent, setCheckedIndependent] = useState<boolean>(false);
  const [checkedPassphrase, setCheckedPassphrase] = useState<boolean>(false);
  const [checkedAdvisory, setCheckedAdvisory] = useState<boolean>(false);

  const isAr = lang === "ar";
  const isEs = lang === "es";
  const isVi = lang === "vi";

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(CONSENT_STORAGE_KEY);
      if (saved !== "true") {
        setNeedsConsent(true);
      }
    } catch {
      setNeedsConsent(true);
    }
  }, []);

  const isVisible = needsConsent || forceOpen;
  if (!isVisible) return null;

  const canProceed = forceOpen || (checkedIndependent && checkedPassphrase && checkedAdvisory);

  function handleAccept() {
    if (!canProceed) return;
    try {
      window.localStorage.setItem(CONSENT_STORAGE_KEY, "true");
    } catch {
      // Ignore storage restrictions
    }
    setNeedsConsent(false);
    if (onCloseForce) onCloseForce();
  }

  const checkboxStyle = (isChecked: boolean) => ({
    display: "flex" as const,
    gap: "12px",
    alignItems: "flex-start" as const,
    padding: "16px",
    borderRadius: "16px",
    background: "var(--bg-main)",
    border: `1px solid ${isChecked ? "var(--accent-primary)" : "var(--border-light)"}`,
    cursor: "pointer",
    fontSize: "13.5px",
    lineHeight: 1.6,
    transition: "all 0.2s ease",
  });

  const nativeCheckboxStyle = {
    marginTop: "2px",
    width: "18px",
    height: "18px",
    accentColor: "var(--accent-primary)",
    cursor: "pointer",
  };

  return (
    <div
      dir={isAr ? "rtl" : "ltr"}
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 100,
        background: "rgba(5, 5, 5, 0.85)",
        backdropFilter: "blur(20px)",
        WebkitBackdropFilter: "blur(20px)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "16px",
      }}
    >
      <div
        className="bento-card"
        style={{
          width: "100%",
          maxWidth: "520px",
          padding: "28px",
          display: "grid",
          gap: "20px",
          boxShadow: "0 24px 60px -15px rgba(0, 0, 0, 0.8), 0 0 40px rgba(0, 102, 255, 0.1)",
          animation: "fadeIn 0.4s cubic-bezier(0.16, 1, 0.3, 1)",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "16px" }}>
          <div
            style={{
              width: "48px",
              height: "48px",
              borderRadius: "16px",
              background: "rgba(0, 102, 255, 0.15)",
              border: "1px solid rgba(0, 102, 255, 0.3)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              flexShrink: 0,
              color: "var(--accent-primary)",
            }}
          >
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>
              <path d="m9 12 2 2 4-4"/>
            </svg>
          </div>
          <div>
            <h2 style={{ margin: 0, fontSize: "18px", fontWeight: 800, color: "var(--text-primary)", letterSpacing: "-0.02em" }}>
              {isAr
                ? "ميثاق الأمان وإخلاء المسؤولية"
                : isEs
                  ? "Acuerdo de Seguridad y Exención"
                  : isVi
                    ? "Cam kết An toàn & Miễn trừ Trách nhiệm"
                    : "Safety Charter & Legal Disclaimer"}
            </h2>
            <p style={{ margin: "4px 0 0", fontSize: "13px", color: "var(--text-secondary)" }}>
              {isAr
                ? "يرجى قراءة البنود التالية والموافقة عليها قبل استخدام TrustMesh."
                : isEs
                  ? "Por favor lea y acepte los términos antes de usar TrustMesh."
                  : isVi
                    ? "Vui lòng đọc và đồng ý các điều khoản trước khi sử dụng TrustMesh."
                    : "Please review and acknowledge before using TrustMesh."}
            </p>
          </div>
        </div>

        <div style={{ display: "grid", gap: "12px" }}>
          <label style={checkboxStyle(checkedIndependent || forceOpen)}>
            <input
              type="checkbox"
              checked={checkedIndependent || forceOpen}
              onChange={(e) => setCheckedIndependent(e.target.checked)}
              style={nativeCheckboxStyle}
            />
            <span style={{ color: "var(--text-primary)" }}>
              <strong style={{ color: "var(--accent-primary)", display: "block", marginBottom: "2px" }}>
                {isAr ? "1. منصة مجتمعية مستقلة" : "1. Independent Community Tool"}
              </strong>
              <span style={{ color: "var(--text-secondary)" }}>
                {isAr
                  ? "أدرك أن TrustMesh أداة أمان مجتمعية مستقلة وليست جهة رسمية تابعة لـ Pi Core Team."
                  : "I understand TrustMesh is an independent community security tool and not affiliated with Pi Core Team."}
              </span>
            </span>
          </label>

          <label style={checkboxStyle(checkedPassphrase || forceOpen)}>
            <input
              type="checkbox"
              checked={checkedPassphrase || forceOpen}
              onChange={(e) => setCheckedPassphrase(e.target.checked)}
              style={nativeCheckboxStyle}
            />
            <span style={{ color: "var(--text-primary)" }}>
              <strong style={{ color: "var(--accent-primary)", display: "block", marginBottom: "2px" }}>
                {isAr ? "2. حماية المفتاح السري (Zero-Passphrase)" : "2. Zero-Passphrase Guarantee"}
              </strong>
              <span style={{ color: "var(--text-secondary)" }}>
                {isAr
                  ? "لن يطلب مني التطبيق أبداً عبارة الاستعادة (24 كلمة)، وأتعهد بعدم كتابتها في أي حقل أو بلاغ."
                  : "This app will never ask for my 24-word passphrase, and I will never enter it in any field."}
              </span>
            </span>
          </label>

          <label style={checkboxStyle(checkedAdvisory || forceOpen)}>
            <input
              type="checkbox"
              checked={checkedAdvisory || forceOpen}
              onChange={(e) => setCheckedAdvisory(e.target.checked)}
              style={nativeCheckboxStyle}
            />
            <span style={{ color: "var(--text-primary)" }}>
              <strong style={{ color: "var(--accent-primary)", display: "block", marginBottom: "2px" }}>
                {isAr ? "3. إخلاء المسؤولية الاسترشادي" : "3. Advisory Risk Intelligence"}
              </strong>
              <span style={{ color: "var(--text-secondary)" }}>
                {isAr
                  ? "نتائج الفحص وتقييمات التطبيقات هي مؤشرات استرشادية لدعم قراري الشخصي، وألتزم بعدم تقديم بلاغات كيدية."
                  : "Scores and app ratings are advisory indicators to assist my own judgment, not financial guarantees."}
              </span>
            </span>
          </label>
        </div>

        <button
          type="button"
          onClick={handleAccept}
          disabled={!canProceed}
          className="btn-primary"
          style={{
            width: "100%",
            marginTop: "8px",
            background: canProceed ? "var(--accent-primary)" : "var(--bg-main)",
            color: canProceed ? "#ffffff" : "var(--text-muted)",
            boxShadow: canProceed ? "0 8px 24px var(--accent-glow)" : "none",
            cursor: canProceed ? "pointer" : "not-allowed",
          }}
        >
          {forceOpen
            ? isAr ? "إغلاق الميثاق" : "Close Charter"
            : isAr ? "أوافق وأبدأ استخدام TrustMesh ✓" : "I Agree & Enter TrustMesh ✓"}
        </button>
      </div>
    </div>
  );
}
