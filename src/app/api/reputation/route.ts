// Updated: 2026-12-10
import { NextRequest, NextResponse } from "next/server";
import { Redis } from "@upstash/redis";
import type {
  CredibilityTier,
  RegistrySummaryItem,
} from "@/types/security";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const REGISTRY_KEY = "trustmesh:registry:v2";
const REPORTERS_KEY = "trustmesh:reporters:v2";
const DISPUTES_KEY = "trustmesh:disputes:v2";
const STATS_SCANS_KEY = "trustmesh:stats:scans";

interface StoredReporterRecord {
  reporterHash: string;
  alias: string;
  credibilityScore: number;
  totalReports: number;
  verifiedReports: number;
  rejectedOrDisputedReports: number;
  lastReportDate: string;
  reportsToday: number;
}

function getRedisClient(): Redis | null {
  const url =
    process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL || "";
  const token =
    process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN || "";
  if (!url || !token) return null;
  return new Redis({ url, token });
}

function computeTier(score: number): CredibilityTier {
  if (score >= 90) return "verified_sentinel";
  if (score >= 70) return "trusted_guardian";
  if (score >= 40) return "new_pioneer";
  return "low_credibility";
}

export async function GET(req: NextRequest) {
  const redis = getRedisClient();
  if (!redis) {
    return NextResponse.json({
      stats: { totalScans: 0, flaggedTargets: 0, activeGuardians: 0 },
      result: null,
    });
  }

  try {
    const { searchParams } = new URL(req.url);
    const query = (searchParams.get("q") || "").trim();

    const [scansCount, registryMap, reportersMap] = await Promise.all([
      redis.get<number>(STATS_SCANS_KEY),
      redis.hgetall<Record<string, RegistrySummaryItem>>(REGISTRY_KEY),
      redis.hgetall<Record<string, StoredReporterRecord>>(REPORTERS_KEY),
    ]);

    const allRegistries = Object.values(registryMap || {});
    const allReporters = Object.values(reportersMap || {});

    const stats = {
      totalScans: Number(scansCount || 0),
      flaggedTargets: allRegistries.length,
      activeGuardians: allReporters.length,
    };

    if (!query) {
      return NextResponse.json({ stats, result: null });
    }

    // 1. Search by Pioneer Alias (e.g. "Pioneer #4594" or "#4594" or "4594")
    const normalizedCode = query.replace(/^pioneer\s*#?/i, "").replace(/^#/, "").toUpperCase();
    const matchedReporter = allReporters.find(
      (rep) =>
        rep.alias.toUpperCase() === query.toUpperCase() ||
        rep.alias.toUpperCase().endsWith(`#${normalizedCode}`)
    );

    if (matchedReporter) {
      const tier = computeTier(matchedReporter.credibilityScore);
      return NextResponse.json({
        stats,
        result: {
          kind: "reporter",
          alias: matchedReporter.alias,
          credibilityScore: matchedReporter.credibilityScore,
          tier,
          totalReports: matchedReporter.totalReports,
          verifiedReports: matchedReporter.verifiedReports,
          rejectedOrDisputedReports: matchedReporter.rejectedOrDisputedReports,
          isFlaggedSpammer: tier === "low_credibility",
        },
      });
    }

    // 2. Search by Wallet or Domain in Registry
    const cleanTarget = query.toLowerCase().replace(/^https?:\/\//, "").replace(/^www\./, "").split("/")[0];
    const matchedTarget =
      registryMap?.[query] ||
      registryMap?.[cleanTarget] ||
      allRegistries.find(
        (item) => item.target.toLowerCase() === query.toLowerCase()
      );

    if (matchedTarget) {
      return NextResponse.json({
        stats,
        result: {
          kind: "target",
          ...matchedTarget,
        },
      });
    }

    return NextResponse.json({
      stats,
      result: {
        kind: "not_found",
        query,
      },
    });
  } catch {
    return NextResponse.json(
      { error: "Failed to query reputation records." },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const target = typeof body?.target === "string" ? body.target.trim() : "";
    const reason = typeof body?.reason === "string" ? body.reason.trim().slice(0, 400) : "";

    if (!target || !reason) {
      return NextResponse.json(
        { error: "Target address/URL and appeal explanation are required." },
        { status: 400 }
      );
    }

    const redis = getRedisClient();
    if (!redis) {
      return NextResponse.json(
        { error: "Storage unavailable." },
        { status: 503 }
      );
    }

    const disputeId = `DSP-${Math.floor(10000 + Math.random() * 90000)}`;
    await redis.lpush(DISPUTES_KEY, {
      disputeId,
      target,
      reason,
      status: "open",
      createdAt: new Date().toISOString(),
    });

    return NextResponse.json({ ok: true, disputeId });
  } catch {
    return NextResponse.json(
      { error: "Failed to submit dispute appeal." },
      { status: 500 }
    );
  }
}
