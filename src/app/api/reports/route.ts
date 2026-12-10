// Updated: 2026-12-10
import { createHash, randomUUID } from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { redisGetJson, redisSetJson, redisZAdd, redisZRange } from "@/lib/redis";
import type {
  CredibilityTier,
  PublicReportItem,
  RegistrySummaryItem,
  ReporterProfileSummary,
  ThreatReportRecord,
  VerificationStatus,
} from "@/types/security";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const REPORTS_LIST_KEY = "trustmesh:reports:v1";
const REGISTRY_MAP_KEY = "trustmesh:registry:v1";
const REPUTATION_MAP_KEY = "trustmesh:reputation:v1";

function hashValue(input: string): string {
  return createHash("sha256").update(input.trim()).digest("hex");
}

function getTodayKey(): string {
  return new Date().toISOString().slice(0, 10);
}

function normalizeTarget(raw: string): string {
  const trimmed = raw.trim();
  if (/^G[A-Z2-7]{55}$/.test(trimmed) || /^M[A-Z2-7]{68}$/.test(trimmed)) {
    return trimmed;
  }
  return trimmed
    .replace(/^https?:\/\//i, "")
    .replace(/^www\./i, "")
    .split("/")[0]
    .trim()
    .toLowerCase();
}

function getTierFromScore(score: number): CredibilityTier {
  if (score >= 85) return "verified_sentinel";
  if (score >= 65) return "trusted_scout";
  if (score >= 40) return "community_reporter";
  return "new_pioneer";
}

function getDailyLimitForTier(tier: CredibilityTier): number {
  switch (tier) {
    case "verified_sentinel":
      return 6;
    case "trusted_scout":
      return 5;
    case "community_reporter":
      return 4;
    case "new_pioneer":
    default:
      return 3;
  }
}

interface StoredReporterState {
  alias: string;
  credibilityScore: number;
  totalReports: number;
  confirmedReports: number;
  dailyCounts: Record<string, number>;
}

function buildReporterSummary(
  reporterKey: string,
  state?: StoredReporterState | null
): ReporterProfileSummary {
  const safeScore =
    typeof state?.credibilityScore === "number" ? state.credibilityScore : 50;
  const tier = getTierFromScore(safeScore);
  const dailyLimit = getDailyLimitForTier(tier);
  const today = getTodayKey();
  const usedToday = state?.dailyCounts?.[today] || 0;

  return {
    alias: state?.alias || `Pioneer-${reporterKey.slice(0, 6).toUpperCase()}`,
    credibilityScore: safeScore,
    tier,
    totalReports: state?.totalReports || 0,
    confirmedReports: state?.confirmedReports || 0,
    dailyRemaining: Math.max(0, dailyLimit - usedToday),
  };
}

function toPublicReport(rec: ThreatReportRecord): PublicReportItem {
  const statusVal: VerificationStatus =
    (rec.verificationStatus as VerificationStatus) ||
    (rec.status as VerificationStatus) ||
    "pending";

  return {
    id: rec.id,
    target: rec.target,
    category: rec.category || "phishing",
    riskLevel: rec.riskLevel || "high",
    verificationStatus: statusVal,
    description: rec.description || "",
    evidence: rec.evidence || "",
    reporterAlias:
      typeof rec.reporterAlias === "string"
        ? rec.reporterAlias
        : rec.reporterHash
          ? `Sentinel-${String(rec.reporterHash).slice(0, 6).toUpperCase()}`
          : "Community-Reporter",
    createdAt: rec.createdAt,
    upvotes: typeof rec.upvotes === "number" ? rec.upvotes : 0,
    disputes: typeof rec.disputes === "number" ? rec.disputes : 0,
  };
}

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const reporterUid = (searchParams.get("reporterUid") || "").trim();
    const reporterUsername = (searchParams.get("reporterUsername") || "").trim();

    const reports =
      (await redisGetJson<ThreatReportRecord[]>(REPORTS_LIST_KEY)) || [];
    const registryMap =
      (await redisGetJson<Record<string, RegistrySummaryItem>>(
        REGISTRY_MAP_KEY
      )) || {};
    const repMap =
      (await redisGetJson<Record<string, StoredReporterState>>(
        REPUTATION_MAP_KEY
      )) || {};

    const publicReports = reports.map(toPublicReport);
    const registryItems = Object.values(registryMap).sort(
      (a, b) =>
        (b.reportersCount ?? b.reportsCount ?? 0) -
        (a.reportersCount ?? a.reportsCount ?? 0)
    );

    let myProfile: ReporterProfileSummary | null = null;
    if (reporterUid || reporterUsername) {
      const key = hashValue(reporterUid || reporterUsername);
      myProfile = buildReporterSummary(key, repMap[key] || null);
    }

    return NextResponse.json({
      reports: publicReports,
      registry: registryItems,
      myProfile,
    });
  } catch {
    return NextResponse.json(
      { error: "Failed to load reports registry." },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();

    const rawTarget = String(body?.target || "").trim();
    const target = normalizeTarget(rawTarget);
    const category = String(body?.category || "phishing").trim();
    const riskLevel = String(body?.riskLevel || "high").trim();
    const description = String(body?.description || "").trim();
    const evidence = String(body?.evidence || "").trim();
    const reporterUid = String(body?.reporterUid || "").trim();
    const reporterUsername = String(body?.reporterUsername || "").trim();

    if (!target || target.length < 3) {
      return NextResponse.json(
        { error: "Target wallet or domain is required." },
        { status: 400 }
      );
    }

    if (!description || description.length < 8) {
      return NextResponse.json(
        { error: "Please provide a clear description of the threat." },
        { status: 400 }
      );
    }

    const identitySource = reporterUid || reporterUsername || "anonymous-session";
    const reporterKey = hashValue(identitySource);

    const repMap =
      (await redisGetJson<Record<string, StoredReporterState>>(
        REPUTATION_MAP_KEY
      )) || {};

    const currentRep: StoredReporterState = repMap[reporterKey] || {
      alias: reporterUsername
        ? `@${reporterUsername}`
        : `Pioneer-${reporterKey.slice(0, 6).toUpperCase()}`,
      credibilityScore: 55,
      totalReports: 0,
      confirmedReports: 0,
      dailyCounts: {},
    };

    if (reporterUsername && !currentRep.alias.startsWith("@")) {
      currentRep.alias = `@${reporterUsername}`;
    }

    const today = getTodayKey();
    const usedToday = currentRep.dailyCounts[today] || 0;
    const tier = getTierFromScore(currentRep.credibilityScore);
    const dailyLimit = getDailyLimitForTier(tier);

    if (usedToday >= dailyLimit) {
      return NextResponse.json(
        {
          error: `Daily report limit (${dailyLimit}) reached for tier ${tier}.`,
        },
        { status: 429 }
      );
    }

    const reports =
      (await redisGetJson<ThreatReportRecord[]>(REPORTS_LIST_KEY)) || [];

    const duplicateExists = reports.some(
      (r) =>
        normalizeTarget(r.target) === target &&
        r.reporterHash === reporterKey &&
        r.createdAt.slice(0, 10) === today
    );

    if (duplicateExists) {
      return NextResponse.json(
        {
          error:
            "You have already submitted a report for this target today.",
        },
        { status: 409 }
      );
    }

    const nowIso = new Date().toISOString();
    const newReport: ThreatReportRecord = {
      id: `rep_${randomUUID().slice(0, 8)}`,
      target,
      category,
      riskLevel,
      description,
      evidence,
      reporterHash: reporterKey,
      reporterAlias: currentRep.alias,
      createdAt: nowIso,
      status: "pending",
      verificationStatus: "pending",
      upvotes: 1,
      disputes: 0,
    };

    const updatedReports = [newReport, ...reports].slice(0, 500);
    await redisSetJson(REPORTS_LIST_KEY, updatedReports);

    const registryMap =
      (await redisGetJson<Record<string, RegistrySummaryItem>>(
        REGISTRY_MAP_KEY
      )) || {};

    const existingEntry = registryMap[target];
    const nextReportersCount = (existingEntry?.reportersCount ?? existingEntry?.reportsCount ?? 0) + 1;
    const isVerifiedReporter = tier === "verified_sentinel" || tier === "trusted_scout";
    const nextVerifiedReportersCount =
      (existingEntry?.verifiedReportersCount ?? 0) + (isVerifiedReporter ? 1 : 0);

    registryMap[target] = {
      target,
      category,
      riskLevel,
      verificationStatus: existingEntry?.verificationStatus || "pending",
      reportsCount: nextReportersCount,
      reportersCount: nextReportersCount,
      verifiedReportersCount: nextVerifiedReportersCount,
      lastReportedAt: nowIso,
    };
    await redisSetJson(REGISTRY_MAP_KEY, registryMap);

    currentRep.totalReports += 1;
    currentRep.dailyCounts[today] = usedToday + 1;
    currentRep.credibilityScore = Math.min(100, currentRep.credibilityScore + 1);
    repMap[reporterKey] = currentRep;
    await redisSetJson(REPUTATION_MAP_KEY, repMap);

    try {
      await redisZAdd(`trustmesh:target_reports:${target}`, Date.now(), newReport.id);
      await redisZRange(`trustmesh:target_reports:${target}`, 0, 10);
    } catch {
      // Sorted set index is supplementary
    }

    const publicReport = toPublicReport(newReport);
    const myProfile = buildReporterSummary(reporterKey, currentRep);

    return NextResponse.json(
      {
        report: publicReport,
        registryItem: registryMap[target],
        myProfile,
      },
      { status: 201 }
    );
  } catch {
    return NextResponse.json(
      { error: "Failed to submit threat report." },
      { status: 500 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const body = await req.json();
    const reportId = String(body?.reportId || body?.id || "").trim();
    const action = String(body?.action || "").trim();

    if (!reportId) {
      return NextResponse.json(
        { error: "reportId is required." },
        { status: 400 }
      );
    }

    const reports =
      (await redisGetJson<ThreatReportRecord[]>(REPORTS_LIST_KEY)) || [];

    const idx = reports.findIndex((r) => r.id === reportId);
    if (idx === -1) {
      return NextResponse.json(
        { error: "Report not found." },
        { status: 404 }
      );
    }

    const targetReport = reports[idx];
    if (action === "upvote") {
      targetReport.upvotes = (targetReport.upvotes || 0) + 1;
      if ((targetReport.upvotes || 0) >= 3) {
        targetReport.status = "verified";
        targetReport.verificationStatus = "verified";
      }
    } else if (action === "dispute") {
      targetReport.disputes = (targetReport.disputes || 0) + 1;
      targetReport.status = "disputed";
      targetReport.verificationStatus = "disputed";
    }

    reports[idx] = targetReport;
    await redisSetJson(REPORTS_LIST_KEY, reports);

    return NextResponse.json({
      report: toPublicReport(targetReport),
    });
  } catch {
    return NextResponse.json(
      { error: "Failed to update report." },
      { status: 500 }
    );
  }
}
