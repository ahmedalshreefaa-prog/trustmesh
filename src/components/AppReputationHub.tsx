// Updated: 2026-12-12
"use client";

import React, { useEffect, useState } from "react";
import type { EcosystemAppReputation, PiAuthenticatedUser } from "@/types/security";

interface AppReputationHubProps {
  user: PiAuthenticatedUser | null;
  lang: string;
  darkMode: boolean;
  onQuickReportApp?: (domainOrName: string) => void;
}

export function AppReputationHub({ user, lang, darkMode, onQuickReportApp }: AppReputationHubProps) {
  const [apps, setApps] = useState<EcosystemAppReputation[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const isAr = lang === "ar";

  const getAuthToken = () => {
    if (typeof window !== "undefined") return localStorage.getItem("pi_access_token");
    return null;
  };

  useEffect(() => {
    let active = true;
    const timer = setTimeout(() => {
      setLoading(true);
      const url = searchQuery.trim() ? `/api/apps?q=${encodeURIComponent(searchQuery.trim())}` : "/api/apps";
      const token = getAuthToken();

      fetch(url, { 
        cache: "no-store",
        headers: { ...(token ? { "Authorization": `Bearer ${token}` } : {}) }
      })
        .then((res) => res.json())
        .then((data) => {
          if (!active) return;
          setApps(Array.isArray(data?.apps) ? data.apps : []);
        })
        .catch(() => {})
        .finally(() => { if (active) setLoading(false); });
    }, 300);

    return () => { active = false; clearTimeout(timer); };
  }, [searchQuery]);

  return (
    <section style={{ display: "grid", gap: "20px", animation: "fadeIn 0.3s ease" }}>
      {/* Header & Search */}
      <div className="bento-card" style={{ display: "grid", gap: "16px" }}>
        <div>
          <h2 style={{ margin: 0, fontSize: "20px", fontWeight: 800, letterSpacing: "-0.02em" }}>
            {isAr ? "دليل وسمعة التطبيقات" : "App Reputation Directory"}
          </h2>
          <p style={{ margin: "6px 0 0", fontSize: "13.5px", color: "var(--text-secondary)" }}>
            {isAr ? "ابحث عن أي تطبيق في منظومة Pi وشوف سمعته ومؤشر ثقته." : "Search any app in the Pi ecosystem and view its trust score."}
          </p>
        </div>
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder={isAr ? "ابحث بالاسم أو النطاق..." : "Search by name or domain..."}
          className="input-field"
        />
      </div>

      {feedback && (
        <div style={{ padding: "14px", borderRadius: "12px", background: feedback.type === "ok" ? "rgba(0, 230, 118, 0.1)" : "rgba(255, 61, 0, 0.1)", color: feedback.type === "ok" ? "var(--color-safe)" : "var(--color-danger)", fontSize: "14px", fontWeight: 600 }}>
          {feedback.text}
        </div>
      )}

      {/* Apps List */}
      {loading ? (
        <div style={{ textAlign: "center", padding: "40px", color: "var(--text-secondary)" }}>
          {isAr ? "جاري البحث..." : "Searching..."}
        </div>
      ) : apps.length === 0 ? (
        <div className="bento-card" style={{ textAlign: "center", padding: "40px" }}>
          <div style={{ fontSize: "16px", fontWeight: 700, marginBottom: "8px" }}>
            {isAr ? "لم يتم العثور على تطبيق" : "No apps found"}
          </div>
          <div style={{ fontSize: "13px", color: "var(--text-secondary)" }}>
            {isAr ? "جرب البحث باسم مختلف أو أضف التطبيق." : "Try a different name or add the app."}
          </div>
        </div>
      ) : (
        <div style={{ display: "grid", gap: "12px" }}>
          {apps.map((app) => {
            const isOfficial = Boolean(app.isOfficialCoreTeam);
            const scoreColor = app.trustScore >= 85 ? "var(--color-safe)" : app.trustScore >= 60 ? "var(--color-warning)" : "var(--color-danger)";

            return (
              <div key={app.id} className="bento-card" style={{ display: "grid", gap: "12px", borderColor: isOfficial ? "var(--accent-primary)" : "var(--border-light)" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "10px" }}>
                  <div>
                    <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                      <span style={{ fontWeight: 800, fontSize: "16px" }}>{app.name}</span>
                      {isOfficial && (
                        <span style={{ fontSize: "10px", fontWeight: 800, padding: "2px 8px", borderRadius: "999px", background: "rgba(0, 102, 255, 0.15)", color: "var(--accent-primary)" }}>
                          {isAr ? "رسمي" : "Official"}
                        </span>
                      )}
                    </div>
                    <div style={{ fontSize: "12px", color: "var(--text-secondary)", fontFamily: "monospace", marginTop: "4px" }}>{app.domain}</div>
                  </div>
                  <div style={{ padding: "8px 14px", borderRadius: "12px", background: "var(--bg-main)", border: `1px solid ${scoreColor}`, textAlign: "center" }}>
                    <div style={{ fontWeight: 900, fontSize: "16px", color: scoreColor }}>{app.trustScore}%</div>
                    <div style={{ fontSize: "9px", color: "var(--text-secondary)", fontWeight: 700 }}>TRUST</div>
                  </div>
                </div>

                <p style={{ margin: 0, fontSize: "13.5px", color: "var(--text-secondary)", lineHeight: 1.5 }}>
                  {isAr ? app.descriptionAr : app.descriptionEn}
                </p>

                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", paddingTop: "12px", borderTop: "1px solid var(--border-light)" }}>
                  <span style={{ color: "var(--color-warning)", fontWeight: 800, fontSize: "13px" }}>
                    ★ {app.averageRating > 0 ? app.averageRating : "New"} ({app.totalReviews})
                  </span>
                  {!isOfficial && onQuickReportApp && (
                    <button type="button" onClick={() => onQuickReportApp(app.domain)} style={{ padding: "6px 12px", borderRadius: "8px", border: "1px solid var(--color-danger)", background: "transparent", color: "var(--color-danger)", fontWeight: 700, fontSize: "12px", cursor: "pointer" }}>
                      {isAr ? "إبلاغ" : "Report"}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
