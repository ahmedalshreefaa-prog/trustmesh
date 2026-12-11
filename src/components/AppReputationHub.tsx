// Updated: 2026-12-11
"use client";

import React, { useEffect, useState } from "react";
import type { EcosystemAppReputation, PiAuthenticatedUser } from "@/types/security";

interface AppReputationHubProps {
  user: PiAuthenticatedUser | null;
  lang: string;
  darkMode: boolean;
}

export function AppReputationHub({
  user,
  lang,
  darkMode,
}: AppReputationHubProps) {
  const [apps, setApps] = useState<EcosystemAppReputation[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [selectedAppId, setSelectedAppId] = useState<string>("");
  const [showAddApp, setShowAddApp] = useState<boolean>(false);
  const [newName, setNewName] = useState<string>("");
  const [newDomain, setNewDomain] = useState<string>("");
  const [newCategory, setNewCategory] = useState<string>("utility");
  const [ratingValue, setRatingValue] = useState<number>(5);
  const [reportIncident, setReportIncident] = useState<boolean>(false);
  const [incidentTxHash, setIncidentTxHash] = useState<string>("");
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const isAr = lang === "ar";

  useEffect(() => {
    let active = true;
    fetch("/api/apps", { cache: "no-store" })
      .then((res) => res.json())
      .then((data) => {
        if (active && Array.isArray(data?.apps)) {
          setApps(data.apps);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  async function handleSubmitRating(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);

    if (!user?.uid) {
      setFeedback({
        type: "err",
        text: isAr
          ? "يرجى ربط حساب Pi أولاً من أعلى الصفحة للتصويت أو إضافة تطبيق."
          : "Please connect your Pi account at the top first to rate or add an app.",
      });
      return;
    }

    if (!selectedAppId && (!newName.trim() || !newDomain.trim())) {
      setFeedback({
        type: "err",
        text: isAr
          ? "اختر تطبيقاً من القائمة أو أدخل اسم ونطاق التطبيق الجديد."
          : "Select an existing app or enter a new app name and domain.",
      });
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/apps", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          appId: selectedAppId || undefined,
          name: newName.trim() || undefined,
          domain: newDomain.trim() || undefined,
          category: newCategory,
          rating: ratingValue,
          reportIncident,
          txHash: incidentTxHash.trim() || undefined,
          voterUid: user.uid,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({
          type: "err",
          text:
            res.status === 409
              ? isAr
                ? "لقد قمت بتقييم هذا التطبيق مسبقاً."
                : "You have already rated this application."
              : data?.error || (isAr ? "تعذر إرسال التقييم." : "Failed to submit rating."),
        });
        return;
      }

      if (Array.isArray(data?.apps)) {
        setApps(data.apps);
      }
      setSelectedAppId("");
      setNewName("");
      setNewDomain("");
      setReportIncident(false);
      setIncidentTxHash("");
      setShowAddApp(false);
      setFeedback({
        type: "ok",
        text: isAr
          ? "✅ تم تسجيل تقييمك وتحديث مؤشر ثقة التطبيق بنجاح!"
          : "✅ Your rating was recorded and the app trust score has been updated!",
      });
    } catch {
      setFeedback({
        type: "err",
        text: isAr ? "خطأ في الاتصال بالخادم." : "Network error.",
      });
    } finally {
      setSubmitting(false);
    }
  }

  const cardBg = darkMode ? "rgba(15, 23, 42, 0.78)" : "#ffffff";
  const inputBg = darkMode ? "rgba(23, 32, 51, 0.9)" : "#f1f5f9";
  const borderCol = darkMode
    ? "rgba(148, 163, 184, 0.18)"
    : "rgba(15, 23, 42, 0.1)";
  const textSub = darkMode ? "#94a3b8" : "#475569";

  const filteredApps = apps.filter((app) => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      app.name.toLowerCase().includes(q) ||
      app.domain.toLowerCase().includes(q) ||
      app.category.toLowerCase().includes(q)
    );
  });

  return (
    <section style={{ display: "grid", gap: "14px" }}>
      {/* Header Card */}
      <div
        style={{
          background: cardBg,
          backdropFilter: "blur(14px)",
          border: `1px solid ${borderCol}`,
          borderRadius: "20px",
          padding: "16px",
          display: "grid",
          gap: "12px",
        }}
      >
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "flex-start",
            gap: "10px",
            flexWrap: "wrap",
          }}
        >
          <div>
            <h2 style={{ margin: 0, fontSize: "16px", fontWeight: 900 }}>
              {isAr
                ? "رادار سمعة تطبيقات منظومة Pi"
                : "Pi Ecosystem App Reputation Radar"}
            </h2>
            <p style={{ margin: "4px 0 0", fontSize: "12px", color: textSub }}>
              {isAr
                ? "مؤشر ثقة مركّب يجمع بين تقييمات الرواد الموثقين، الامتثال التقني، وسجل البلاغات."
                : "Composite trust index combining verified Pioneer ratings, technical hygiene, and incident logs."}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setShowAddApp((prev) => !prev);
              setSelectedAppId("");
            }}
            style={{
              padding: "9px 14px",
              borderRadius: "12px",
              border: "none",
              background: "linear-gradient(135deg, #7c3aed, #6d28d9)",
              color: "#ffffff",
              fontWeight: 800,
              fontSize: "12px",
              cursor: "pointer",
            }}
          >
            {showAddApp
              ? isAr
                ? "إغلاق"
                : "Close"
              : isAr
                ? "+ تقييم / إضافة تطبيق"
                : "+ Rate / Add App"}
          </button>
        </div>

        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder={
            isAr
              ? "ابحث باسم التطبيق أو النطاق (مثل pichainmall.com)..."
              : "Search by app name or domain (e.g. pichainmall.com)..."
          }
          style={{
            width: "100%",
            boxSizing: "border-box",
            padding: "11px 14px",
            borderRadius: "12px",
            border: `1px solid ${borderCol}`,
            background: inputBg,
            color: "inherit",
            fontSize: "13px",
          }}
        />
      </div>

      {/* Rating / Add App Form */}
      {(showAddApp || selectedAppId) && (
        <form
          onSubmit={handleSubmitRating}
          style={{
            background: cardBg,
            backdropFilter: "blur(14px)",
            border: "1px solid rgba(124, 58, 237, 0.45)",
            borderRadius: "20px",
            padding: "16px",
            display: "grid",
            gap: "11px",
          }}
        >
          <div style={{ fontWeight: 800, fontSize: "14px" }}>
            {selectedAppId
              ? isAr
                ? `تقييم التطبيق: ${apps.find((a) => a.id === selectedAppId)?.name || ""}`
                : `Rate App: ${apps.find((a) => a.id === selectedAppId)?.name || ""}`
              : isAr
                ? "إضافة وتقييم تطبيق في منظومة Pi"
                : "Add & Rate a Pi Ecosystem Application"}
          </div>

          {!selectedAppId && (
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "8px" }}>
              <input
                type="text"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder={isAr ? "اسم التطبيق" : "Application Name"}
                style={{
                  padding: "10px 12px",
                  borderRadius: "11px",
                  border: `1px solid ${borderCol}`,
                  background: inputBg,
                  color: "inherit",
                  fontSize: "12.5px",
                }}
              />
              <input
                type="text"
                value={newDomain}
                onChange={(e) => setNewDomain(e.target.value)}
                placeholder={isAr ? "النطاق (example.com)" : "Domain (example.com)"}
                style={{
                  padding: "10px 12px",
                  borderRadius: "11px",
                  border: `1px solid ${borderCol}`,
                  background: inputBg,
                  color: "inherit",
                  fontSize: "12.5px",
                }}
              />
            </div>
          )}

          {/* Star Selector */}
          <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
            <span style={{ fontSize: "12.5px", fontWeight: 700 }}>
              {isAr ? "تقييم تجربتك:" : "Your Rating:"}
            </span>
            {[1, 2, 3, 4, 5].map((star) => (
              <button
                key={star}
                type="button"
                onClick={() => setRatingValue(star)}
                style={{
                  padding: "6px 12px",
                  borderRadius: "10px",
                  border: `1px solid ${
                    ratingValue >= star ? "#f59e0b" : borderCol
                  }`,
                  background:
                    ratingValue >= star
                      ? "rgba(245, 158, 11, 0.2)"
                      : inputBg,
                  color: ratingValue >= star ? "#fbbf24" : textSub,
                  fontWeight: 800,
                  fontSize: "12.5px",
                  cursor: "pointer",
                }}
              >
                {star} ★
              </button>
            ))}
          </div>

          <label
            style={{
              display: "flex",
              alignItems: "center",
              gap: "8px",
              fontSize: "12px",
              color: textSub,
              cursor: "pointer",
            }}
          >
            <input
              type="checkbox"
              checked={reportIncident}
              onChange={(e) => setReportIncident(e.target.checked)}
            />
            <span>
              {isAr
                ? "الإبلاغ عن مخالفة مالية مدعومة برقم معاملة (Tx Hash)"
                : "Report a verified transaction incident (requires Tx Hash)"}
            </span>
          </label>

          {reportIncident && (
            <input
              type="text"
              value={incidentTxHash}
              onChange={(e) => setIncidentTxHash(e.target.value)}
              placeholder={
                isAr ? "أدخل رقم المعاملة Tx Hash للتحقق..." : "Enter Tx Hash proof..."
              }
              style={{
                padding: "10px 12px",
                borderRadius: "11px",
                border: `1px solid ${borderCol}`,
                background: inputBg,
                color: "inherit",
                fontSize: "12.5px",
              }}
            />
          )}

          <div style={{ display: "flex", gap: "8px" }}>
            <button
              type="submit"
              disabled={submitting}
              style={{
                flex: 1,
                padding: "11px",
                borderRadius: "12px",
                border: "none",
                background: "linear-gradient(135deg, #f59e0b, #d97706)",
                color: "#0f172a",
                fontWeight: 800,
                fontSize: "13px",
                cursor: submitting ? "wait" : "pointer",
              }}
            >
              {submitting
                ? isAr
                  ? "جاري الحفظ..."
                  : "Saving..."
                : isAr
                  ? "اعتماد التقييم الموثق"
                  : "Submit Verified Rating"}
            </button>
            {selectedAppId && (
              <button
                type="button"
                onClick={() => setSelectedAppId("")}
                style={{
                  padding: "11px 14px",
                  borderRadius: "12px",
                  border: `1px solid ${borderCol}`,
                  background: inputBg,
                  color: "inherit",
                  fontSize: "12.5px",
                  cursor: "pointer",
                }}
              >
                {isAr ? "إلغاء" : "Cancel"}
              </button>
            )}
          </div>
        </form>
      )}

      {feedback && (
        <div
          style={{
            padding: "11px 14px",
            borderRadius: "12px",
            fontSize: "12.5px",
            background:
              feedback.type === "ok"
                ? "rgba(16, 185, 129, 0.16)"
                : "rgba(239, 68, 68, 0.16)",
            color: feedback.type === "ok" ? "#34d399" : "#fca5a5",
          }}
        >
          {feedback.text}
        </div>
      )}

      {/* Apps List */}
      {loading ? (
        <div style={{ textAlign: "center", padding: "20px", color: textSub }}>
          {isAr ? "جاري تحميل مؤشر التطبيقات..." : "Loading ecosystem index..."}
        </div>
      ) : (
        <div style={{ display: "grid", gap: "11px" }}>
          {filteredApps.map((app) => {
            const scoreColor =
              app.trustScore >= 85
                ? "#34d399"
                : app.trustScore >= 60
                  ? "#fbbf24"
                  : "#f87171";

            return (
              <div
                key={app.id}
                style={{
                  background: cardBg,
                  backdropFilter: "blur(14px)",
                  border: `1px solid ${borderCol}`,
                  borderRadius: "18px",
                  padding: "15px",
                  display: "grid",
                  gap: "10px",
                }}
              >
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    gap: "10px",
                  }}
                >
                  <div>
                    <div style={{ fontWeight: 900, fontSize: "15px" }}>
                      {app.name}
                    </div>
                    <div
                      style={{
                        fontSize: "11.5px",
                        color: "#38bdf8",
                        fontFamily: "monospace",
                      }}
                    >
                      {app.domain}
                    </div>
                  </div>
                  <div
                    style={{
                      padding: "6px 12px",
                      borderRadius: "12px",
                      background: "rgba(15, 23, 42, 0.55)",
                      border: `1px solid ${scoreColor}`,
                      textAlign: "center",
                    }}
                  >
                    <div
                      style={{
                        fontWeight: 900,
                        fontSize: "15px",
                        color: scoreColor,
                      }}
                    >
                      {app.trustScore}%
                    </div>
                    <div style={{ fontSize: "9.5px", color: textSub }}>
                      {isAr ? "مؤشر الثقة" : "Trust"}
                    </div>
                  </div>
                </div>

                <p style={{ margin: 0, fontSize: "12.5px", color: textSub }}>
                  {isAr ? app.descriptionAr : app.descriptionEn}
                </p>

                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    flexWrap: "wrap",
                    gap: "8px",
                    paddingTop: "8px",
                    borderTop: `1px solid ${borderCol}`,
                    fontSize: "11.5px",
                  }}
                >
                  <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
                    <span style={{ color: "#fbbf24", fontWeight: 800 }}>
                      ★ {app.averageRating} ({app.totalReviews})
                    </span>
                    <span
                      style={{
                        padding: "2px 8px",
                        borderRadius: "999px",
                        background: "rgba(16, 185, 129, 0.14)",
                        color: "#34d399",
                        fontSize: "10.5px",
                      }}
                    >
                      HTTPS ✓
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setSelectedAppId(app.id);
                      setShowAddApp(false);
                    }}
                    style={{
                      padding: "6px 12px",
                      borderRadius: "9px",
                      border: `1px solid ${borderCol}`,
                      background: inputBg,
                      color: "inherit",
                      fontWeight: 700,
                      fontSize: "11.5px",
                      cursor: "pointer",
                    }}
                  >
                    {isAr ? "قيّم التطبيق ★" : "Rate App ★"}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
