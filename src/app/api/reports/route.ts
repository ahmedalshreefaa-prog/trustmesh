// Updated: 2026-12-11
import { createHash, randomUUID } from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { redisGetJson, redisSetJson, redisZAdd } from "@/lib/redis";
import {
  isOfficialPiEntity,
  normalizeDomainOrTarget,
} from "@/lib/official-whitelist";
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

const HORIZON_MAINNET = "https://api.mainnet.minepi.com";
const REPORTS_LIST_KEY = "trustmesh:reports:v1";
const REGISTRY_MAP_KEY = "trustmesh:registry:v1";
const REPUTATION_MAP_KEY = "trustmesh:reputation:v1";

function hashValue(input: string): string {
  return createHash("sha256").update(input.trim()).digest("hex");
}

function getTodayKey(): string {
  return new Date().toISOString().slice(0, 10);
}

function isValidPiWallet(value: string): boolean {
  const trimmed = value.trim();
  return /^G[A-Z2-7]{55}$/.test(trimmed) || /^M[A-Z2-7]{68}$/.test(trimmed);
}

function getTierFromScore(score: number): CredibilityTier {
  if (score >= 85) return "verified_sentinel";
  if (score >= 65) return "trusted_guardian";
  if (score < 40) return "low_credibility";
  return "community_reporter";
}

function getDailyLimitForTier(tier: CredibilityTier): number {
  switch (tier) {
    case "verified_sentinel":
      return 6;
    case "trusted_guardian":
      return 5;
    case "low_credibility":
      return 1;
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

interface OnChainProofVerification {
  checked: boolean;
  valid: boolean;
  targetParticipated: boolean;
  reason: string;
}

/**
 * Verifies a submitted Tx Hash directly against Pi Horizon Mainnet
 * and confirms the suspect wallet actually participated in that transaction.
 */
async function verifyTxHashOnChain(
  txHash: string,
  suspectTarget: string
): Promise<OnChainProofVerification> {
  const cleanHash = txHash.trim().toLowerCase();
  if (!/^[a-f0-9]{64}$/.test(cleanHash)) {
    return {
      checked: true,
      valid: false,
      targetParticipated: false,
      reason: "Invalid Tx Hash format (must be 64 hexadecimal characters).",
    };
  }

  try {
    const txRes = await fetch(
      `${HORIZON_MAINNET}/transactions/${encodeURIComponent(cleanHash)}`,
      { cache: "no-store" }
    );

    if (txRes.status === 404) {
      return {
        checked: true,
        valid: false,
        targetParticipated: false,
        reason: "Transaction hash was not found on Pi Mainnet.",
      };
    }

    if (!txRes.ok) {
      return {
        checked: false,
        valid: false,
        targetParticipated: false,
        reason: "Pi Horizon temporarily unreachable for Tx verification.",
      };
    }

    const txData = await txRes.json();
    if (txData?.successful === false) {
      return {
        checked: true,
        valid: false,
        targetParticipated: false,
        reason: "Transaction failed on-chain and cannot serve as transfer proof.",
      };
    }

    if (!isValidPiWallet(suspectTarget)) {
      return {
        checked: true,
        valid: true,
        targetParticipated: true,
        reason: "Transaction confirmed on Pi Mainnet.",
      };
    }

    const participants = new Set<string>();
    if (typeof txData?.source_account === "string") {
      participants.add(txData.source_account.trim());
    }

    const opsRes = await fetch(
      `${HORIZON_MAINNET}/transactions/${encodeURIComponent(cleanHash)}/operations?limit=25`,
      { cache: "no-store" }
    );

    if (opsRes.ok) {
      const opsPayload = await opsRes.json();
      const records: Array<Record<string, unknown>> =
        opsPayload?._embedded?.records || [];
      for (const op of records) {
        if (typeof op.from === "string") participants.add(op.from.trim());
        if (typeof op.to === "string") participants.add(op.to.trim());
        if (typeof op.source_account === "string") {
          participants.add(op.source_account.trim());
        }
        if (typeof op.account === "string") participants.add(op.account.trim());
      }
    }

    const participated = participants.has(suspectTarget.trim());
    if (!participated) {
      return {
        checked: true,
        valid: false,
        targetParticipated: false,
        reason:
          "Tx Hash exists on-chain, but the reported wallet is NOT a participant in this transaction.",
      };
    }

    return {
      checked: true,
      valid: true,
      targetParticipated: true,
      reason: "Confirmed on Pi Mainnet with verified wallet participation.",
    };
  } catch {
    return {
      checked: false,
      valid: false,
      targetParticipated: false,
      reason: "Network timeout while verifying Tx Hash on Horizon.",
    };
  }
}

function buildReporterSummary(
  reporterKey: string,
  state?: StoredReporterState | null
): ReporterProfileSummary {
  const safeScore =
    typeof state?.credibilityScore === "number" ? state.credibilityScore : 55;
  const tier = getTierFromScore(safeScore);
  const dailyLimit = getDailyLimitForTier(tier);
  const today = getTodayKey();
  const usedToday = state?.dailyCounts?.[today] || 0;

  return {
    alias: state?.alias || `Pioneer #${reporterKey.slice(0, 4).toUpperCase()}`,
    credibilityScore: safeScore,
    tier,
    totalReports: state?.totalReports || 0,
    confirmedReports: state?.confirmedReports || 0,
    dailyRemaining: Math.max(0, dailyLimit - usedToday),
    reportsToday: usedToday,
    dailyLimit,
  };
}

function toPublicReport(
  rec: ThreatReportRecord,
  viewerHash?: string,
  repMap?: Record<string, StoredReporterState>
): PublicReportItem {
  const statusVal: VerificationStatus =
    (rec.verificationStatus as VerificationStatus) ||
    (rec.status as VerificationStatus) ||
    "pending_review";

  const repState = rec.reporterHash ? repMap?.[rec.reporterHash] : undefined;
  const score =
    typeof repState?.credibilityScore === "number"
      ? repState.credibilityScore
      : 55;

  return {
    id: rec.id,
    reportId: rec.id,
    target: rec.target,
    suspectWalletOrUrl: rec.target,
    category: rec.category || "phishing",
    riskLevel: rec.riskLevel || "high",
    verificationStatus: statusVal,
    description: rec.description || "",
    summary: rec.description || "",
    evidence: rec.evidence || "",
    evidenceImage:
      typeof rec.evidence === "string" && rec.evidence.startsWith("data:image")
        ? rec.evidence
        : undefined,
    incidentDate:
      typeof rec.incidentDate === "string"
        ? rec.incidentDate
        : rec.createdAt.slice(0, 10),
    reporterAlias:
      typeof rec.reporterAlias === "string"
        ? rec.reporterAlias
        : rec.reporterHash
          ? `Pioneer #${String(rec.reporterHash).slice(0, 4).toUpperCase()}`
          : "Pioneer",
    reporterTier: getTierFromScore(score),
    reporterCredibilityScore: score,
    isOwnReport: Boolean(viewerHash && rec.reporterHash === viewerHash),
    createdAt: rec.createdAt,
    upvotes: typeof rec.upvotes === "number" ? rec.upvotes : 0,
    disputes: typeof rec.disputes === "number" ? rec.disputes : 0,
  };
}

function extractViewerIdentity(req: NextRequest): string {
  const { searchParams } = new URL(req.url);
  const authHeader = req.headers.get("authorization") || "";
  const bearer = authHeader.replace(/^Bearer\s+/i, "").trim();
  const uid = (searchParams.get("reporterUid") || "").trim();
  const username = (searchParams.get("reporterUsername") || "").trim();
  return uid || username || bearer || "";
}

export async function GET(req: NextRequest) {
  try {
    const viewerIdentity = extractViewerIdentity(req);
    const viewerHash = viewerIdentity ? hashValue(viewerIdentity) : undefined;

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

    const publicReports = reports.map((r) =>
      toPublicReport(r, viewerHash, repMap)
    );
    const registryItems = Object.values(registryMap).sort(
      (a, b) =>
        (b.reportersCount ?? b.reportsCount ?? 0) -
        (a.reportersCount ?? a.reportsCount ?? 0)
    );

    const myProfile = viewerHash
      ? buildReporterSummary(viewerHash, repMap[viewerHash] || null)
      : null;

    return NextResponse.json({
      reports: publicReports,
      count: publicReports.length,
      registry: registryItems,
      registrySummary: registryItems,
      myProfile,
      storageMode: "persistent-upstash",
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

    const rawTarget = String(
      body?.suspectWalletOrUrl || body?.target || ""
    ).trim();
    const target = normalizeDomainOrTarget(rawTarget);
    const category = String(
      body?.category || body?.targetType || "phishing"
    ).trim();
    const riskLevel = String(body?.riskLevel || "high").trim();
    const description = String(
      body?.summary || body?.description || ""
    ).trim();
    const txHash = String(body?.txHash || "").trim();
    const incidentDate = String(body?.incidentDate || getTodayKey()).trim();
    const evidenceImage = String(
      body?.evidenceImage || body?.evidence || ""
    ).trim();

    const reporterUid = String(body?.reporterUid || "").trim();
    const reporterUsername = String(body?.reporterUsername || "").trim();
    const authToken = String(body?.authToken || "").trim();

    if (!target || target.length < 3) {
      return NextResponse.json(
        { error: "Target wallet or domain is required." },
        { status: 400 }
      );
    }

    // Hard Protection: Block reports targeting Official Pi Core Team domains/wallets
    if (isOfficialPiEntity(target)) {
      return NextResponse.json(
        {
          error:
            "Protected Entity: Official Pi Network domains and Core Team addresses cannot be flagged.",
        },
        { status: 403 }
      );
    }

    if (!description || description.length < 8) {
      return NextResponse.json(
        { error: "Please provide a clear description of the incident (min 8 chars)." },
        { status: 400 }
      );
    }

    const identitySource =
      reporterUid || reporterUsername || authToken || "anonymous-session";
    const reporterKey = hashValue(identitySource);

    const repMap =
      (await redisGetJson<Record<string, StoredReporterState>>(
        REPUTATION_MAP_KEY
      )) || {};

    const currentRep: StoredReporterState = repMap[reporterKey] || {
      alias: reporterUsername
        ? `@${reporterUsername}`
        : `Pioneer #${reporterKey.slice(0, 4).toUpperCase()}`,
      credibilityScore: 55,
      totalReports: 0,
      confirmedReports: 0,
      dailyCounts: {},
    };

    const today = getTodayKey();
    const usedToday = currentRep.dailyCounts[today] || 0;
    const tier = getTierFromScore(currentRep.credibilityScore);
    const dailyLimit = getDailyLimitForTier(tier);

    if (usedToday >= dailyLimit) {
      return NextResponse.json(
        {
          error: `Daily report limit (${dailyLimit}) reached for your tier.`,
        },
        { status: 429 }
      );
    }

    const reports =
      (await redisGetJson<ThreatReportRecord[]>(REPORTS_LIST_KEY)) || [];

    const duplicateExists = reports.some(
      (r) =>
        normalizeDomainOrTarget(r.target) === target &&
        r.reporterHash === reporterKey
    );

    if (duplicateExists) {
      return NextResponse.json(
        { error: "You have already reported this target." },
        { status: 409 }
      );
    }

    // Strict On-Chain Multi-Party Verification when Tx Hash is provided
    let verificationStatus: VerificationStatus = "pending_review";
    let onChainProofNote = "";

    if (txHash) {
      const proof = await verifyTxHashOnChain(txHash, target);
      if (proof.checked && !proof.valid) {
        currentRep.credibilityScore = Math.max(
          0,
          currentRep.credibilityScore - 12
        );
        repMap[reporterKey] = currentRep;
        await redisSetJson(REPUTATION_MAP_KEY, repMap);

        return NextResponse.json(
          { error: `On-Chain Proof Rejected: ${proof.reason}` },
          { status: 422 }
        );
      }

      if (proof.valid && proof.targetParticipated) {
        verificationStatus = "on_chain_verified";
        onChainProofNote = proof.reason;
      }
    }

    const nowIso = new Date().toISOString();
    const newReport: ThreatReportRecord = {
      id: `REP-${randomUUID().slice(0, 6).toUpperCase()}`,
      target,
      category,
      riskLevel,
      description,
      evidence: evidenceImage || txHash,
      txHash: txHash || undefined,
      incidentDate,
      onChainProofNote: onChainProofNote || undefined,
      reporterHash: reporterKey,
      reporterAlias: currentRep.alias,
      createdAt: nowIso,
      status: verificationStatus,
      verificationStatus,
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
    const nextReportersCount =
      (existingEntry?.reportersCount ?? existingEntry?.reportsCount ?? 0) + 1;
    const isVerifiedProof =
      verificationStatus === "on_chain_verified" ||
      tier === "verified_sentinel" ||
      tier === "trusted_guardian";

    const nextVerifiedReportersCount =
      (existingEntry?.verifiedReportersCount ?? 0) + (isVerifiedProof ? 1 : 0);

    const effectiveStatus: VerificationStatus =
      verificationStatus === "on_chain_verified" ||
      existingEntry?.verificationStatus === "on_chain_verified"
        ? "on_chain_verified"
        : nextVerifiedReportersCount >= 2
          ? "community_verified"
          : "pending_review";

    registryMap[target] = {
      target,
      category,
      riskLevel,
      verificationStatus: effectiveStatus,
      reportsCount: nextReportersCount,
      reportersCount: nextReportersCount,
      verifiedReportersCount: nextVerifiedReportersCount,
      lastReportedAt: nowIso,
    };
    await redisSetJson(REGISTRY_MAP_KEY, registryMap);

    currentRep.totalReports += 1;
    if (verificationStatus === "on_chain_verified") {
      currentRep.confirmedReports += 1;
      currentRep.credibilityScore = Math.min(100, currentRep.credibilityScore + 5);
    } else {
      currentRep.credibilityScore = Math.min(100, currentRep.credibilityScore + 1);
    }
    currentRep.dailyCounts[today] = usedToday + 1;
    repMap[reporterKey] = currentRep;
    await redisSetJson(REPUTATION_MAP_KEY, repMap);

    try {
      await redisZAdd(`trustmesh:target_reports:${target}`, Date.now(), newReport.id);
    } catch {
      // Supplementary index
    }

    return NextResponse.json(
      {
        report: toPublicReport(newReport, reporterKey, repMap),
        verificationStatus,
        registryItem: registryMap[target],
        myProfile: buildReporterSummary(reporterKey, currentRep),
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

export async function DELETE(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const reportId = (searchParams.get("reportId") || "").trim();
    const viewerIdentity = extractViewerIdentity(req);

    if (!reportId || !viewerIdentity) {
      return NextResponse.json(
        { error: "Report ID and authentication are required." },
        { status: 400 }
      );
    }

    const viewerHash = hashValue(viewerIdentity);
    const reports =
      (await redisGetJson<ThreatReportRecord[]>(REPORTS_LIST_KEY)) || [];

    const targetReport = reports.find((r) => r.id === reportId);
    if (!targetReport) {
      return NextResponse.json({ error: "Report not found." }, { status: 404 });
    }

    if (targetReport.reporterHash !== viewerHash) {
      return NextResponse.json(
        { error: "You can only withdraw your own reports." },
        { status: 403 }
      );
    }

    const remaining = reports.filter((r) => r.id !== reportId);
    await redisSetJson(REPORTS_LIST_KEY, remaining);

    return NextResponse.json({ deleted: true, reportId });
  } catch {
    return NextResponse.json(
      { error: "Failed to withdraw report." },
      { status: 500 }
    );
  }
}
