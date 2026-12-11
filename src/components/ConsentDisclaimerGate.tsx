// Updated: 2026-12-11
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

  const canProceed =
    forceOpen || (checkedIndependent && checkedPassphrase && checkedAdvisory);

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

  return (
    <div
      dir={isAr ? "rtl" : "ltr"}
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 100,
        background: "rgba(3, 7, 18, 0.86)",
        backdropFilter: "blur(16px)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "16px",
      }}
    >
      <div
        style={{
          width: "100%",
          maxWidth: "520px",
          borderRadius: "24px",
          padding: "24px",
          background: darkMode
            ? "linear-gradient(160deg, rgba(15, 23, 42, 0.96), rgba(9, 13, 26, 0.98))"
            : "#ffffff",
          border: "1px solid rgba(245, 158, 11, 0.35)",
          boxShadow:
            "0 25px 60px -15px rgba(0, 0, 0, 0.65), 0 0 30px rgba(124, 58, 237, 0.18)",
          color: darkMode ? "#f8fafc" : "#0f172a",
          display: "grid",
          gap: "16px",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
          <div
            style={{
              width: "44px",
              height: "44px",
              borderRadius: "14px",
              background: "linear-gradient(135deg, #f59e0b, #7c3aed)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: "20px",
              color: "#fff",
              fontWeight: 900,
              flexShrink: 0,
            }}
          >
            🛡️
          </div>
          <div>
            <h2 style={{ margin: 0, fontSize: "17px", fontWeight: 900 }}>
              {isAr
                ? "ميثاق الأمان وإخلاء المسؤولية"
                : isEs
                  ? "Acuerdo de Seguridad y Exención"
                  : isVi
                    ? "Cam kết An toàn & Miễn trừ Trách nhiệm"
                    : "Safety Charter & Legal Disclaimer"}
            </h2>
            <p
              style={{
                margin: "3px 0 0",
                fontSize: "12px",
                color: darkMode ? "#94a3b8" : "#475569",
              }}
            >
              {isAr
                ? "يرجى قراءة البنود التالية والموافقة عليها قبل استخدام TrustMesh"
                : isEs
                  ? "Por favor lea y acepte los términos antes de usar TrustMesh"
                  : isVi
                    ? "Vui lòng đọc và đồng ý các điều khoản trước khi sử dụng TrustMesh"
                    : "Please review and acknowledge before using TrustMesh"}
            </p>
          </div>
        </div>

        <div style={{ display: "grid", gap: "10px" }}>
          <label
            style={{
              display: "flex",
              gap: "10px",
              alignItems: "flex-start",
              padding: "12px",
              borderRadius: "14px",
              background: darkMode
                ? "rgba(30, 41, 59, 0.65)"
                : "rgba(241, 245, 249, 0.9)",
              border: `1px solid ${
                checkedIndependent || forceOpen
                  ? "rgba(245, 158, 11, 0.45)"
                  : "rgba(148, 163, 184, 0.18)"
              }`,
              cursor: "pointer",
              fontSize: "12.5px",
              lineHeight: 1.55,
            }}
          >
            <input
              type="checkbox"
              checked={checkedIndependent || forceOpen}
              onChange={(e) => setCheckedIndependent(e.target.checked)}
              style={{ marginTop: "3px", accentColor: "#f59e0b" }}
            />
            <span>
              <strong>
                {isAr
                  ? "1. منصة مجتمعية مستقلة:"
                  : isEs
                    ? "1. Plataforma Independiente:"
                    : isVi
                      ? "1. Nền tảng Độc lập:"
                      : "1. Independent Community Tool:"}
              </strong>{" "}
              {isAr
                ? "أدرك أن TrustMesh أداة أمان مجتمعية مستقلة وليست جهة رسمية تابعة لـ Pi Core Team."
                : isEs
                  ? "Entiendo que TrustMesh es una herramienta comunitaria independiente y no oficial de Pi Core Team."
                  : isVi
                    ? "Tôi hiểu TrustMesh là công cụ cộng đồng độc lập, không thuộc Pi Core Team."
                    : "I understand TrustMesh is an independent community security tool and not affiliated with Pi Core Team."}
            </span>
          </label>

          <label
            style={{
              display: "flex",
              gap: "10px",
              alignItems: "flex-start",
              padding: "12px",
              borderRadius: "14px",
              background: darkMode
                ? "rgba(30, 41, 59, 0.65)"
                : "rgba(241, 245, 249, 0.9)",
              border: `1px solid ${
                checkedPassphrase || forceOpen
                  ? "rgba(16, 185, 129, 0.45)"
                  : "rgba(148, 163, 184, 0.18)"
              }`,
              cursor: "pointer",
              fontSize: "12.5px",
              lineHeight: 1.55,
            }}
          >
            <input
              type="checkbox"
              checked={checkedPassphrase || forceOpen}
              onChange={(e) => setCheckedPassphrase(e.target.checked)}
              style={{ marginTop: "3px", accentColor: "#10b981" }}
            />
            <span>
              <strong>
                {isAr
                  ? "2. حماية المفتاح السري (Zero-Passphrase):"
                  : isEs
                    ? "2. Cero Frase de Contraseña:"
                    : isVi
                      ? "2. Không bao giờ nhập Passphrase:"
                      : "2. Zero-Passphrase Guarantee:"}
              </strong>{" "}
              {isAr
                ? "لن يطلب مني التطبيق أبداً عبارة الاستعادة (24 كلمة)، وأتعهد بعدم كتابتها في أي حقل أو بلاغ."
                : isEs
                  ? "La app nunca pedirá mi frase de 24 palabras y me comprometo a no escribirla en ningún formulario."
                  : isVi
                    ? "Ứng dụng không bao giờ yêu cầu cụm mật khẩu 24 từ và tôi cam kết không nhập vào bất kỳ đâu."
                    : "This app will never ask for my 24-word passphrase, and I will never enter it in any field or report."}
            </span>
          </label>

          <label
            style={{
              display: "flex",
              gap: "10px",
              alignItems: "flex-start",
              padding: "12px",
              borderRadius: "14px",
              background: darkMode
                ? "rgba(30, 41, 59, 0.65)"
                : "rgba(241, 245, 249, 0.9)",
              border: `1px solid ${
                checkedAdvisory || forceOpen
                  ? "rgba(56, 189, 248, 0.45)"
                  : "rgba(148, 163, 184, 0.18)"
              }`,
              cursor: "pointer",
              fontSize: "12.5px",
              lineHeight: 1.55,
            }}
          >
            <input
              type="checkbox"
              checked={checkedAdvisory || forceOpen}
              onChange={(e) => setCheckedAdvisory(e.target.checked)}
              style={{ marginTop: "3px", accentColor: "#38bdf8" }}
            />
            <span>
              <strong>
                {isAr
                  ? "3. إخلاء المسؤولية الاسترشادي:"
                  : isEs
                    ? "3. Naturaleza Informativa:"
                    : isVi
                      ? "3. Miễn trừ Tư vấn:"
                      : "3. Advisory Risk Intelligence:"}
              </strong>{" "}
              {isAr
                ? "نتائج الفحص وتقييمات التطبيقات هي مؤشرات استرشادية لدعم قراري الشخصي وليست ضماناً مالياً، وألتزم بعدم تقديم بلاغات كيدية."
                : isEs
                  ? "Los puntajes son indicadores informativos y no garantías financieras; me comprometo a no enviar reportes falsos."
                  : isVi
                    ? "Điểm số chỉ mang tính tham khảo hỗ trợ quyết định cá nhân, không phải bảo lãnh tài chính."
                    : "Scores and app ratings are advisory indicators to assist my own judgment, not financial guarantees."}
            </span>
          </label>
        </div>

        <button
          type="button"
          onClick={handleAccept}
          disabled={!canProceed}
          style={{
            padding: "13px 18px",
            borderRadius: "14px",
            border: "none",
            background: canProceed
              ? "linear-gradient(135deg, #f59e0b, #d97706)"
              : "rgba(148, 163, 184, 0.25)",
            color: canProceed ? "#0f172a" : "#94a3b8",
            fontWeight: 900,
            fontSize: "14px",
            cursor: canProceed ? "pointer" : "not-allowed",
            transition: "all 0.2s ease",
          }}
        >
          {forceOpen
            ? isAr
              ? "إغلاق الميثاق"
              : "Close Charter"
            : isAr
              ? "أوافق وأبدأ استخدام TrustMesh ✓"
              : isEs
                ? "Acepto y Continuar ✓"
                : isVi
                  ? "Tôi đồng ý & Bắt đầu ✓"
                  : "I Agree & Enter TrustMesh ✓"}
        </button>
      </div>
    </div>
  );
}
