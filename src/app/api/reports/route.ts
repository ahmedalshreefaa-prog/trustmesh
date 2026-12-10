// Updated: 2026-12-10
import { NextRequest, NextResponse } from "next/server";
import { Redis } from "@upstash/redis";
import crypto from "crypto";
import type {
  CredibilityTier,
  PublicReportItem,
  RegistrySummaryItem,
  ReporterProfileSummary,
  VerificationStatus,
} from "@/types/security";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const PI_API_ME = "https://api.minepi.com/v2/me";
const HORIZON_MAINNET = "https://api.mainnet.minepi.com";

const REPORTS_LIST_KEY = "trustmesh:reports:v2";
const REGISTRY_KEY = "trustmesh:registry:v2";
const REPORTERS_KEY = "trustmesh:reporters:v2";
const DEDUPE_SET_KEY = "trustmesh:dedupe:v2";

interface StoredReportRecord extends PublicReportItem {
  reporterHash: string;
}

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

function hashIdentity(uid: string): string {
  const salt = process.env.TRUSTMESH_HASH_SALT || "trustmesh-pi-2026-privacy";
  return crypto
    .createHash("sha256")
    .update(`${salt}:${uid}`)
    .digest("hex");
}

function buildAnonymizedAlias(reporterHash: string): string {
  const code = reporterHash.slice(0, 4).toUpperCase();
  return `Pioneer #${code}`;
}

function computeTier(score: number): CredibilityTier {
  if (score >= 90) return "verified_sentinel";
  if (score >= 70) return "trusted_guardian";
  if (score >= 40) return "new_pioneer";
  return "low_credibility";
}

function getDailyLimitForTier(tier: CredibilityTier): number {
  switch (tier) {
    case "verified_sentinel":
      return 6;
    case "trusted_guardian":
      return 4;
    case "new_pioneer":
      return 2;
    case "low_credibility":
      return 1;
  }
}

async function verifyPiAccessToken(
  token: string
): Promise<{ uid: string; username: string } | null> {
  if (!token || token.length < 10) return null;
  try {
    const res = await fetch(PI_API_ME, {
      headers: { Authorization: `Bearer ${token}` },
      cache: "no-store",
    });
    if (!res.ok) return null;
    const data = await res.json();
    if (!data?.uid) return null;
    return {
      uid: String(data.uid),
      username: String(data.username || "pioneer"),
    };
  } catch {
    return null;
  }
}

async function verifyTransactionOnHorizon(
  txHash: string,
  targetWalletOrUrl: string,
  targetType: "wallet" | "url"
): Promise<{ valid: boolean; reason: string }> {
  const cleanHash = txHash.trim();
  if (!/^[a-fA-F0-9]{64}$/.test(cleanHash)) {
    return {
      valid: false,
      reason: "Invalid Tx Hash format (must be 64 hex characters).",
    };
  }

  try {
    const txRes = await fetch(
      `${HORIZON_MAINNET}/transactions/${encodeURIComponent(cleanHash)}`,
      { cache: "no-store" }
    );
    if (!txRes.ok) {
      return {
        valid: false,
        reason: "Transaction hash not found on Pi Mainnet.",
      };
    }

    const txData = await txRes.json();
    if (!txData?.successful) {
      return {
        valid: false,
        reason: "Transaction did not succeed on Pi Mainnet.",
      };
    }

    if (targetType === "wallet") {
      // Check operations to verify the suspect wallet was actually involved in this transaction
      const opsRes = await fetch(
        `${HORIZON_MAINNET}/transactions/${encodeURIComponent(cleanHash)}/operations`,
        { cache: "no-store" }
      );
      if (opsRes.ok) {
        const opsPayload = await opsRes.json();
        const ops: Array<Record<string, unknown>> =
          opsPayload?._embedded?.records || [];
        const targetUpper = targetWalletOrUrl.trim().toUpperCase();
        const involvesTarget = ops.some(
          (op) =>
            String(op.from || "").toUpperCase() === targetUpper ||
            String(op.to || "").toUpperCase() === targetUpper ||
            String(op.account || "").toUpperCase() === targetUpper ||
            String(op.source_account || "").toUpperCase() === targetUpper
        );

        if (!involvesTarget && String(txData.source_account || "").toUpperCase() !== targetUpper) {
          return {
            valid: false,
            reason:
              "This transaction hash does not involve the reported wallet address.",
          };
        }
      }
    }

    return { valid: true, reason: "Verified on Pi Mainnet." };
  } catch {
    return {
      valid: false,
      reason: "Unable to verify transaction on Horizon right now.",
    };
  }
}

function sanitizeSummary(raw: string): string {
  // Strip phone numbers or email-like PII to comply with privacy & anti-doxxing rules
  return raw
    .replace(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g, "[email-redacted]")
    .replace(/\+?\d[\d\s-]{8,}\d/g, "[phone-redacted]")
    .trim()
    .slice(0, 420);
}

export async function GET(req: NextRequest) {
  const redis = getRedisClient();
  if (!redis) {
    return NextResponse.json({
      reports: [],
      count: 0,
      registrySummary: [],
      myProfile: null,
      storageMode: "memory-fallback",
    });
  }

  try {
    const authHeader = req.headers.get("authorization") || "";
    const bearerToken = authHeader.startsWith("Bearer ")
      ? authHeader.slice(7).trim()
      : "";

    let currentUserHash: string | null = null;
    if (bearerToken) {
      const piUser = await verifyPiAccessToken(bearerToken);
      if (piUser) {
        currentUserHash = hashIdentity(piUser.uid);
      }
    }

    const rawReports =
      (await redis.lrange<StoredReportRecord>(REPORTS_LIST_KEY, 0, 59)) || [];
    const registryMap =
      (await redis.hgetall<Record<string, RegistrySummaryItem>>(REGISTRY_KEY)) ||
      {};

    const publicReports: PublicReportItem[] = rawReports.map((item) => {
      const { reporterHash, ...rest } = item;
      return {
        ...rest,
        isOwnReport: Boolean(currentUserHash && reporterHash === currentUserHash),
      };
    });

    const registrySummary = Object.values(registryMap).sort((a, b) =>
      b.lastUpdated.localeCompare(a.lastUpdated)
    );

    let myProfile: ReporterProfileSummary | null = null;
    if (currentUserHash) {
      const storedProfile = await redis.hget<StoredReporterRecord>(
        REPORTERS_KEY,
        currentUserHash
      );
      const today = new Date().toISOString().slice(0, 10);
      const score = storedProfile?.credibilityScore ?? 70;
      const tier = computeTier(score);
      const reportsToday =
        storedProfile?.lastReportDate === today
          ? storedProfile.reportsToday
          : 0;

      myProfile = {
        alias: storedProfile?.alias || buildAnonymizedAlias(currentUserHash),
        credibilityScore: score,
        tier,
        totalReports: storedProfile?.totalReports ?? 0,
        verifiedReports: storedProfile?.verifiedReports ?? 0,
        rejectedOrDisputedReports:
          storedProfile?.rejectedOrDisputedReports ?? 0,
        dailyLimit: getDailyLimitForTier(tier),
        reportsToday,
        isRestricted: tier === "low_credibility",
      };
    }

    return NextResponse.json({
      reports: publicReports,
      count: publicReports.length,
      registrySummary,
      myProfile,
      storageMode: "persistent-upstash",
    });
  } catch {
    return NextResponse.json(
      { error: "Failed to load verified registry." },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const authToken =
      typeof body?.authToken === "string" ? body.authToken.trim() : "";
    const piUser = await verifyPiAccessToken(authToken);

    if (!piUser) {
      return NextResponse.json(
        { error: "Unauthorized Pi session." },
        { status: 401 }
      );
    }

    const redis = getRedisClient();
    if (!redis) {
      return NextResponse.json(
        { error: "Persistent storage is not configured." },
        { status: 503 }
      );
    }

    const targetType: "wallet" | "url" =
      body?.targetType === "url" ? "url" : "wallet";
    const rawTarget =
      typeof body?.suspectWalletOrUrl === "string"
        ? body.suspectWalletOrUrl.trim()
        : "";
    const incidentDate =
      typeof body?.incidentDate === "string" && body.incidentDate.trim()
        ? body.incidentDate.trim().slice(0, 10)
        : new Date().toISOString().slice(0, 10);
    const txHash =
      typeof body?.txHash === "string" ? body.txHash.trim() : "";
    const rawSummary =
      typeof body?.summary === "string" ? body.summary.trim() : "";
    const evidenceImage =
      typeof body?.evidenceImage === "string" &&
      body.evidenceImage.startsWith("data:image/") &&
      body.evidenceImage.length <= 160_000
        ? body.evidenceImage
        : undefined;

    if (!rawTarget || !rawSummary) {
      return NextResponse.json(
        { error: "Target and incident description are required." },
        { status: 400 }
      );
    }

    // Validate wallet format if wallet report
    let normalizedTarget = rawTarget;
    if (targetType === "wallet") {
      if (!/^[GM][A-Z2-7]{55,68}$/.test(rawTarget)) {
        return NextResponse.json(
          { error: "Invalid Pi wallet public address format." },
          { status: 400 }
        );
      }
      // Verify wallet actually exists on Pi Mainnet before accepting report
      const acctRes = await fetch(
        `${HORIZON_MAINNET}/accounts/${encodeURIComponent(rawTarget)}`,
        { cache: "no-store" }
      );
      if (acctRes.status === 404) {
        return NextResponse.json(
          {
            error:
              "Wallet does not exist on Pi Mainnet. Cannot file a report against a non-existent address.",
          },
          { status: 400 }
        );
      }
    } else {
      try {
        const parsed = new URL(
          /^https?:\/\//i.test(rawTarget) ? rawTarget : `https://${rawTarget}`
        );
        normalizedTarget = parsed.hostname.toLowerCase().replace(/^www\./, "");
        if (
          normalizedTarget === "minepi.com" ||
          normalizedTarget.endsWith(".minepi.com") ||
          normalizedTarget === "pi.app" ||
          normalizedTarget === "pinet.com"
        ) {
          return NextResponse.json(
            { error: "Official Pi Network domains cannot be flagged." },
            { status: 400 }
          );
        }
      } catch {
        return NextResponse.json(
          { error: "Invalid URL format." },
          { status: 400 }
        );
      }
    }

    const reporterHash = hashIdentity(piUser.uid);
    const alias = buildAnonymizedAlias(reporterHash);
    const today = new Date().toISOString().slice(0, 10);

    // Load or initialize reporter credibility profile
    const existingProfile = await redis.hget<StoredReporterRecord>(
      REPORTERS_KEY,
      reporterHash
    );
    const currentScore = existingProfile?.credibilityScore ?? 70;
    const currentTier = computeTier(currentScore);
    const dailyLimit = getDailyLimitForTier(currentTier);
    const reportsToday =
      existingProfile?.lastReportDate === today
        ? existingProfile.reportsToday
        : 0;

    if (reportsToday >= dailyLimit) {
      return NextResponse.json(
        {
          error: `Daily report limit (${dailyLimit}) reached for your current credibility tier.`,
        },
        { status: 429 }
      );
    }

    // Prevent duplicate report by same user on same target
    const dedupeKey = `${reporterHash}:${normalizedTarget}`;
    const alreadyReported = await redis.sismember(DEDUPE_SET_KEY, dedupeKey);
    if (alreadyReported) {
      return NextResponse.json(
        { error: "Duplicate report blocked." },
        { status: 409 }
      );
    }

    // Optional On-Chain Transaction Hash Verification
    let verificationStatus: VerificationStatus = "pending_review";
    let credibilityDelta = 0;

    if (txHash) {
      const txCheck = await verifyTransactionOnHorizon(
        txHash,
        normalizedTarget,
        targetType
      );
      if (!txCheck.valid) {
        // Penalize invalid/fabricated TxHash submission slightly to deter fake reports
        const penalizedScore = Math.max(10, currentScore - 8);
        await redis.hset(REPORTERS_KEY, {
          [reporterHash]: {
            reporterHash,
            alias,
            credibilityScore: penalizedScore,
            totalReports: existingProfile?.totalReports ?? 0,
            verifiedReports: existingProfile?.verifiedReports ?? 0,
            rejectedOrDisputedReports:
              (existingProfile?.rejectedOrDisputedReports ?? 0) + 1,
            lastReportDate: today,
            reportsToday,
          } satisfies StoredReporterRecord,
        });

        return NextResponse.json(
          {
            error: `Transaction proof rejected: ${txCheck.reason}`,
          },
          { status: 400 }
        );
      }

      verificationStatus = "on_chain_verified";
      credibilityDelta = 5;
    } else if (currentTier === "verified_sentinel") {
      verificationStatus = "community_verified";
      credibilityDelta = 2;
    }

    const updatedScore = Math.min(100, Math.max(0, currentScore + credibilityDelta));
    const updatedTier = computeTier(updatedScore);
    const cleanSummary = sanitizeSummary(rawSummary);
    const reportId = `TM-${Math.floor(100000 + Math.random() * 900000)}`;
    const nowIso = new Date().toISOString();

    const newRecord: StoredReportRecord = {
      reportId,
      targetType,
      suspectWalletOrUrl: normalizedTarget,
      incidentDate,
      txHash: txHash || undefined,
      summary: cleanSummary,
      evidenceImage,
      reporterAlias: alias,
      reporterCredibilityScore: updatedScore,
      reporterTier: updatedTier,
      verificationStatus,
      verifiedIdentity: true,
      reporterHash,
      createdAt: nowIso,
    };

    // Update Registry Summary
    const existingReg = await redis.hget<RegistrySummaryItem>(
      REGISTRY_KEY,
      normalizedTarget
    );
    const nextReportersCount = (existingReg?.reportersCount ?? 0) + 1;
    const nextVerifiedCount =
      (existingReg?.verifiedReportersCount ?? 0) +
      (verificationStatus === "on_chain_verified" ||
      verificationStatus === "community_verified"
        ? 1
        : 0);

    let nextStatus: VerificationStatus =
      existingReg?.verificationStatus || verificationStatus;
    if (
      verificationStatus === "on_chain_verified" ||
      existingReg?.verificationStatus === "on_chain_verified"
    ) {
      nextStatus = "on_chain_verified";
    } else if (nextReportersCount >= 2 || nextVerifiedCount >= 1) {
      nextStatus = "community_verified";
    }

    const computedSafetyScore =
      nextStatus === "on_chain_verified"
        ? Math.max(10, 35 - nextReportersCount * 5)
        : nextStatus === "community_verified"
          ? Math.max(20, 48 - nextReportersCount * 6)
          : 72;

    const updatedRegistryItem: RegistrySummaryItem = {
      target: normalizedTarget,
      targetType,
      reportersCount: nextReportersCount,
      verifiedReportersCount: nextVerifiedCount,
      safetyScore: computedSafetyScore,
      verificationStatus: nextStatus,
      reason: cleanSummary,
      lastUpdated: today,
    };

    // Persist atomically
    await Promise.all([
      redis.lpush(REPORTS_LIST_KEY, newRecord),
      redis.ltrim(REPORTS_LIST_KEY, 0, 199),
      redis.hset(REGISTRY_KEY, { [normalizedTarget]: updatedRegistryItem }),
      redis.sadd(DEDUPE_SET_KEY, dedupeKey),
      redis.hset(REPORTERS_KEY, {
        [reporterHash]: {
          reporterHash,
          alias,
          credibilityScore: updatedScore,
          totalReports: (existingProfile?.totalReports ?? 0) + 1,
          verifiedReports:
            (existingProfile?.verifiedReports ?? 0) +
            (verificationStatus === "on_chain_verified" ? 1 : 0),
          rejectedOrDisputedReports:
            existingProfile?.rejectedOrDisputedReports ?? 0,
          lastReportDate: today,
          reportsToday: reportsToday + 1,
        } satisfies StoredReporterRecord,
      }),
    ]);

    return NextResponse.json({
      ok: true,
      reportId,
      verificationStatus,
      credibilityScore: updatedScore,
      storageMode: "persistent-upstash",
    });
  } catch {
    return NextResponse.json(
      { error: "Failed to record report." },
      { status: 500 }
    );
  }
}

/**
 * Allows a verified Pioneer to withdraw/delete their own report (Privacy & Right to Erasure).
 */
export async function DELETE(req: NextRequest) {
  try {
    const authHeader = req.headers.get("authorization") || "";
    const bearerToken = authHeader.startsWith("Bearer ")
      ? authHeader.slice(7).trim()
      : "";
    const piUser = await verifyPiAccessToken(bearerToken);
    if (!piUser) {
      return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const reportId = (searchParams.get("reportId") || "").trim();
    if (!reportId) {
      return NextResponse.json(
        { error: "reportId is required." },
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

    const reporterHash = hashIdentity(piUser.uid);
    const allReports =
      (await redis.lrange<StoredReportRecord>(REPORTS_LIST_KEY, 0, 199)) || [];
    const targetReport = allReports.find(
      (r) => r.reportId === reportId && r.reporterHash === reporterHash
    );

    if (!targetReport) {
      return NextResponse.json(
        { error: "Report not found or not owned by your account." },
        { status: 404 }
      );
    }

    const remainingReports = allReports.filter((r) => r.reportId !== reportId);
    await redis.del(REPORTS_LIST_KEY);
    if (remainingReports.length > 0) {
      await redis.rpush(REPORTS_LIST_KEY, ...remainingReports);
    }

    // Remove dedupe lock & update registry count
    await redis.srem(
      DEDUPE_SET_KEY,
      `${reporterHash}:${targetReport.suspectWalletOrUrl}`
    );

    const remainingForTarget = remainingReports.filter(
      (r) => r.suspectWalletOrUrl === targetReport.suspectWalletOrUrl
    );
    if (remainingForTarget.length === 0) {
      await redis.hdel(REGISTRY_KEY, targetReport.suspectWalletOrUrl);
    } else {
      const existingReg = await redis.hget<RegistrySummaryItem>(
        REGISTRY_KEY,
        targetReport.suspectWalletOrUrl
      );
      if (existingReg) {
        await redis.hset(REGISTRY_KEY, {
          [targetReport.suspectWalletOrUrl]: {
            ...existingReg,
            reportersCount: remainingForTarget.length,
          },
        });
      }
    }

    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json(
      { error: "Failed to withdraw report." },
      { status: 500 }
    );
  }
}
