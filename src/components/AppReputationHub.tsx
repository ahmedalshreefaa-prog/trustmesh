// Updated: 2026-12-11
"use client";

import React, { useEffect, useState } from "react";
import type { EcosystemAppReputation, PiAuthenticatedUser } from "@/types/security";

interface AppReputationHubProps {
  user: PiAuthenticatedUser | null;
  lang: string;
  darkMode: boolean;
  onQuickReportApp?: (domainOrName: string) => void;
}

export function AppReputationHub({
  user,
  lang,
  darkMode,
  onQuickReportApp,
}: AppReputationHubProps) {
  const [apps, setApps] = useState<EcosystemAppReputation[]>([]);
  const [liveCandidate, setLiveCandidate] = useState<EcosystemAppReputation | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [ratingTargetApp, setRatingTargetApp] = useState<EcosystemAppReputation | null>(null);
  const [showRegisterModal, setShowRegisterModal] = useState<boolean>(false);
  const [regAppName, setRegAppName] = useState<string>("");
  const [regAppDomain, setRegAppDomain] = useState<string>("");
  const [ratingValue, setRatingValue] = useState<number>(5);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const isAr = lang === "ar";

  // دالة مساعدة لجلب التوكن
  const getAuthToken = () => {
    if (typeof window !== "undefined") {
      return localStorage.getItem("pi_access_token");
    }
    return null;
  };

  useEffect(() => {
    let active = true;
    const timer = setTimeout(() => {
      setLoading(true);
      const url = searchQuery.trim()
        ? `/api/apps?q=${encodeURIComponent(searchQuery.trim())}`
        : "/api/apps";

      const token = getAuthToken();

      fetch(url, { 
        cache: "no-store",
        headers: {
          ...(token ? { "Authorization": `Bearer ${token}` } : {})
        }
      })
        .then((res) => res.json())
        .then((data) => {
          if (!active) return;
          setApps(Array.isArray(data?.apps) ? data.apps : []);
          setLiveCandidate(data?.liveProbeCandidate || null);
        })
        .catch(() => {})
        .finally(() => {
          if (active) setLoading(false);
        });
    }, 280);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [searchQuery]);

  async function submitRatingPayload(target: {
    id?: string;
    name: string;
    domain: string;
    category?: string;
  }) {
    setFeedback(null);
    if (!user?.uid) {
      setFeedback({
        type: "err",
        text: isAr
          ? "يرجى ربط حساب Pi أولاً من أعلى الصفحة للتقييم الموثق."
          : "Please connect your Pi account at the top first to submit a verified rating.",
      });
      return;
    }

    setSubmitting(true);
    try {
      const token = getAuthToken();

      const res = await fetch("/api/apps", {
        method: "POST",
        headers: { 
          "Content-Type": "application/json",
          ...(token ? { "Authorization": `Bearer ${token}` } : {})
        },
        body: JSON.stringify({
          action: "rate",
          appId: target.id,
          name: target.name,
          domain: target.domain,
          category: target.category || "ecosystem",
          rating: ratingValue,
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
              : data?.error || (isAr ? "تعذر تسجيل التقييم." : "Failed to submit rating."),
        });
        return;
      }

      if (Array.isArray(data?.apps)) {
        setApps(data.apps);
      }
      setLiveCandidate(null);
      setRatingTargetApp(null);
      setShowRegisterModal(false);
      setRegAppName("");
      setRegAppDomain("");
      setFeedback({
        type: "ok",
        text: isAr
          ? "✅ تم تسجيل تقييمك وتحديث مؤشر الثقة بنجاح!"
          : "✅ Your verified rating has been recorded!",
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

  async function handleSubmitRating(e: React.FormEvent) {
    e.preventDefault();
    if (!ratingTargetApp) return;
    await submitRatingPayload(ratingTargetApp);
  }

  async function handleRegisterAndRate(e: React.FormEvent) {
    e.preventDefault();
    if (!regAppName.trim() || !regAppDomain.trim()) {
      setFeedback({
        type: "err",
        text: isAr
          ? "يرجى إدخال اسم التطبيق والنطاق الصحيح (مثال: appname.pinet.com)."
          : "Please enter both application name and valid domain (e.g. appname.pinet.com).",
      });
      return;
    }
    await submitRatingPayload({
      name: regAppName.trim(),
      domain: regAppDomain.trim(),
      category: "ecosystem",
    });
  }

  const cardBg = darkMode ? "rgba(15, 23, 42, 0.78)" : "#ffffff";
  const inputBg = darkMode ? "rgba(23, 32, 51, 0.9)" : "#f1f5f9";
  const borderCol = darkMode
    ? "rgba(148, 163, 184, 0.18)"
    : "rgba(15, 23, 42, 0.1)";
  const textSub = darkMode ? "#94a3b8" : "#475569";

  const displayList = liveCandidate ? [liveCandidate, ...apps] : apps;

  return (
    <section style={{ display: "grid", gap: "14px" }}>
      {/* Search & Discovery Header */}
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
                ? "دليل وسمعة تطبيقات منظومة Pi"
                : "Pi Ecosystem App Reputation Directory"}
            </h2>
            <p style={{ margin: "4px 0 0", fontSize: "12px", color: textSub }}>
              {isAr
                ? "ابحث بالاسم أو النطاق، أو أضف رابط أي تطبيق جديد لتقييمه أو الإبلاغ عنه."
                : "Search by app name or domain, or submit a new app link to rate or report."}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setShowRegisterModal((prev) => !prev);
              setRegAppName(searchQuery.trim());
            }}
            style={{
              padding: "8px 12px",
              borderRadius: "11px",
              border: "none",
              background: "linear-gradient(135deg, #7c3aed, #6d28d9)",
              color: "#ffffff",
              fontWeight: 800,
              fontSize: "11.5px",
              cursor: "pointer",
            }}
          >
            {showRegisterModal
              ? isAr
                ? "إغلاق"
                : "Close"
              : isAr
                ? "+ إضافة تطبيق للفحص"
                : "+ Add App"}
          </button>
        </div>

        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder={
            isAr
              ? "ابحث باسم التطبيق أو النطاق (مثال: Fireside, Map of Pi, pichainmall.com)..."
              : "Search by app name or domain (e.g. Fireside, Map of Pi)..."
          }
          style={{
            width: "100%",
            boxSizing: "border-box",
            padding: "12px 14px",
            borderRadius: "13px",
            border: "1px solid rgba(124, 58, 237, 0.4)",
            background: inputBg,
            color: "inherit",
            fontSize: "13.5px",
          }}
        />
      </div>

      {/* Register & Rate New App Form */}
      {showRegisterModal && (
        <form
          onSubmit={handleRegisterAndRate}
          style={{
            background: cardBg,
            backdropFilter: "blur(14px)",
            border: "1px solid rgba(124, 58, 237, 0.45)",
            borderRadius: "18px",
            padding: "15px",
            display: "grid",
            gap: "10px",
          }}
        >
          <div style={{ fontWeight: 800, fontSize: "14px" }}>
            {isAr
              ? "إدراج تطبيق جديد من Pi Browser للتقييم"
              : "Index & Rate a Pi Browser Application"}
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "8px" }}>
            <input
              type="text"
              value={regAppName}
              onChange={(e) => setRegAppName(e.target.value)}
              placeholder={isAr ? "اسم التطبيق" : "Application Name"}
              style={{
                padding: "10px 12px",
                borderRadius: "10px",
                border: `1px solid ${borderCol}`,
                background: inputBg,
                color: "inherit",
                fontSize: "12.5px",
              }}
            />
            <input
              type="text"
              value={regAppDomain}
              onChange={(e) => setRegAppDomain(e.target.value)}
              placeholder={
                isAr ? "نطاق التطبيق (app.pinet.com)" : "Domain (app.pinet.com)"
              }
              style={{
                padding: "10px 12px",
                borderRadius: "10px",
                border: `1px solid ${borderCol}`,
                background: inputBg,
                color: "inherit",
                fontSize: "12.5px",
              }}
            />
          </div>
          <div style={{ display: "flex", gap: "7px", flexWrap: "wrap" }}>
            {[1, 2, 3, 4, 5].map((star) => (
              <button
                key={star}
                type="button"
                onClick={() => setRatingValue(star)}
                style={{
                  padding: "6px 12px",
                  borderRadius: "9px",
                  border: `1px solid ${ratingValue >= star ? "#f59e0b" : borderCol}`,
                  background:
                    ratingValue >= star ? "rgba(245, 158, 11, 0.22)" : inputBg,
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
          <button
            type="submit"
            disabled={submitting}
            style={{
              padding: "10px",
              borderRadius: "11px",
              border: "none",
              background: "linear-gradient(135deg, #f59e0b, #d97706)",
              color: "#0f172a",
              fontWeight: 800,
              fontSize: "13px",
              cursor: "pointer",
            }}
          >
            {submitting
              ? isAr
                ? "جاري التسجيل..."
                : "Submitting..."
              : isAr
                ? "حفظ وتقييم التطبيق ★"
                : "Save & Rate App ★"}
          </button>
        </form>
      )}

      {/* Inline Rating Drawer */}
      {ratingTargetApp && (
        <form
          onSubmit={handleSubmitRating}
          style={{
            background: cardBg,
            backdropFilter: "blur(14px)",
            border: "1px solid rgba(245, 158, 11, 0.45)",
            borderRadius: "18px",
            padding: "15px",
            display: "grid",
            gap: "11px",
          }}
        >
          <div style={{ fontWeight: 800, fontSize: "14px" }}>
            {isAr
              ? `تقييم تطبيق: ${ratingTargetApp.name}`
              : `Rate Application: ${ratingTargetApp.name}`}
          </div>

          <div style={{ display: "flex", gap: "7px", flexWrap: "wrap" }}>
            {[1, 2, 3, 4, 5].map((star) => (
              <button
                key={star}
                type="button"
                onClick={() => setRatingValue(star)}
                style={{
                  padding: "7px 13px",
                  borderRadius: "10px",
                  border: `1px solid ${ratingValue >= star ? "#f59e0b" : borderCol}`,
                  background:
                    ratingValue >= star ? "rgba(245, 158, 11, 0.22)" : inputBg,
                  color: ratingValue >= star ? "#fbbf24" : textSub,
                  fontWeight: 800,
                  fontSize: "13px",
                  cursor: "pointer",
                }}
              >
                {star} ★
              </button>
            ))}
          </div>

          <div style={{ display: "flex", gap: "8px" }}>
            <button
              type="submit"
              disabled={submitting}
              style={{
                flex: 1,
                padding: "10px",
                borderRadius: "11px",
                border: "none",
                background: "linear-gradient(135deg, #f59e0b, #d97706)",
                color: "#0f172a",
                fontWeight: 800,
                fontSize: "13px",
                cursor: "pointer",
              }}
            >
              {submitting
                ? isAr
                  ? "جاري الحفظ..."
                  : "Saving..."
                : isAr
                  ? "اعتماد التقييم ★"
                  : "Submit Rating ★"}
            </button>
            <button
              type="button"
              onClick={() => setRatingTargetApp(null)}
              style={{
                padding: "10px 14px",
                borderRadius: "11px",
                border: `1px solid ${borderCol}`,
                background: inputBg,
                color: "inherit",
                fontSize: "12.5px",
                cursor: "pointer",
              }}
            >
              {isAr ? "إلغاء" : "Cancel"}
            </button>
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

      {/* Discovered & Indexed Apps List */}
      {loading ? (
        <div style={{ textAlign: "center", padding: "20px", color: textSub }}>
          {isAr ? "جاري البحث..." : "Searching..."}
        </div>
      ) : displayList.length === 0 ? (
        <div
          style={{
            background: cardBg,
            border: `1px solid ${borderCol}`,
            borderRadius: "18px",
            padding: "18px",
            textAlign: "center",
            display: "grid",
            gap: "10px",
          }}
        >
          <div style={{ fontWeight: 800, fontSize: "14px" }}>
            {isAr
              ? `لم يتم العثور على تطبيق مسجل باسم "${searchQuery}"`
              : `No indexed application found matching "${searchQuery}"`}
          </div>
          <div style={{ fontSize: "12px", color: textSub }}>
            {isAr
              ? "لضمان دقة البيانات وعدم وجود تطبيقات وهمية، يرجى إدخال رابط/نطاق التطبيق الحقيقي لإدراجه وتقييمه."
              : "To prevent fake entries, please provide the application's actual domain to index and rate it."}
          </div>
          <div style={{ display: "flex", justifyContent: "center", gap: "8px" }}>
            <button
              type="button"
              onClick={() => {
                setRegAppName(searchQuery.trim());
                setShowRegisterModal(true);
              }}
              style={{
                padding: "8px 14px",
                borderRadius: "10px",
                border: "none",
                background: "#f59e0b",
                color: "#0f172a",
                fontWeight: 800,
                fontSize: "12px",
                cursor: "pointer",
              }}
            >
              {isAr ? "+ إدراج رابط التطبيق وتقييمه" : "+ Register App Domain"}
            </button>
          </div>
        </div>
      ) : (
        <div style={{ display: "grid", gap: "11px" }}>
          {displayList.map((app) => {
            const isOfficial = Boolean(app.isOfficialCoreTeam);
            const isAudited = Boolean(app.isTechnicallyAudited);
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
                  border: `1px solid ${
                    isOfficial ? "rgba(56, 189, 248, 0.45)" : borderCol
                  }`,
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
                    alignItems: "flex-start",
                    gap: "10px",
                  }}
                >
                  <div>
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: "6px",
                        flexWrap: "wrap",
                      }}
                    >
                      <span style={{ fontWeight: 900, fontSize: "15px" }}>
                        {app.name}
                      </span>
                      {isOfficial && (
                        <span
                          style={{
                            fontSize: "10px",
                            fontWeight: 800,
                            padding: "2px 8px",
                            borderRadius: "999px",
                            background: "rgba(56, 189, 248, 0.18)",
                            color: "#38bdf8",
                          }}
                        >
                          {isAr ? "🏛️ رسمي Pi Core Team" : "🏛️ Official Core Team"}
                        </span>
                      )}
                      {!isOfficial && isAudited && (
                        <span
                          style={{
                            fontSize: "10px",
                            fontWeight: 800,
                            padding: "2px 8px",
                            borderRadius: "999px",
                            background: "rgba(16, 185, 129, 0.18)",
                            color: "#34d399",
                          }}
                        >
                          {isAr ? "🛡️ تدقيق تقني مُجتاز" : "🛡️ Technically Audited"}
                        </span>
                      )}
                    </div>
                    <div
                      style={{
                        fontSize: "11.5px",
                        color: "#38bdf8",
                        fontFamily: "monospace",
                        marginTop: "2px",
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
                    paddingTop: "9px",
                    borderTop: `1px solid ${borderCol}`,
                    fontSize: "11.5px",
                  }}
                >
                  <span style={{ color: "#fbbf24", fontWeight: 800 }}>
                    ★ {app.averageRating > 0 ? app.averageRating : "New"} ({app.totalReviews})
                  </span>

                  <div style={{ display: "flex", gap: "6px" }}>
                    <button
                      type="button"
                      onClick={() => setRatingTargetApp(app)}
                      style={{
                        padding: "6px 11px",
                        borderRadius: "9px",
                        border: `1px solid ${borderCol}`,
                        background: inputBg,
                        color: "inherit",
                        fontWeight: 700,
                        fontSize: "11.5px",
                        cursor: "pointer",
                      }}
                    >
                      {isAr ? "تقييم ★" : "Rate ★"}
                    </button>

                    {!isOfficial && onQuickReportApp && (
                      <button
                        type="button"
                        onClick={() => onQuickReportApp(app.domain)}
                        style={{
                          padding: "6px 11px",
                          borderRadius: "9px",
                          border: "1px solid rgba(239, 68, 68, 0.35)",
                          background: "rgba(239, 68, 68, 0.12)",
                          color: "#fca5a5",
                          fontWeight: 700,
                          fontSize: "11.5px",
                          cursor: "pointer",
                        }}
                      >
                        {isAr ? "بلاغ 🚩" : "Report 🚩"}
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
