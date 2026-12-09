import { NextResponse } from "next/server";

interface IncomingReportPayload {
  targetType?: "wallet" | "url";
  suspectWalletOrUrl?: string;
  incidentDate?: string;
  txHash?: string;
  summary?: string;
  reporterUsername?: string;
  reporterUid?: string;
  authToken?: string;
}

interface StoredReportRecord {
  reportId: string;
  targetType: "wallet" | "url";
  suspectWalletOrUrl: string;
  incidentDate: string;
  txHash?: string;
  summary: string;
  reporterUsername: string;
  reporterKey: string;
  verifiedIdentity: boolean;
  createdAt: string;
}

interface RegistrySummaryItem {
  target: string;
  targetType: "wallet" | "url";
  reportersCount: number;
  safetyScore: number;
  reason: string;
  lastUpdated: string;
}

const inMemoryReports: StoredReportRecord[] = [];
const targetReportersMap = new Map<string, Set<string>>();

function normalizeTargetKey(value: string): string {
  return value.trim().toLowerCase();
}

function sanitizeText(value: string, maxLen: number): string {
  return value.replace(/\s+/g, " ").trim().slice(0, maxLen);
}

function buildRegistrySummary(): RegistrySummaryItem[] {
  const grouped = new Map<string, RegistrySummaryItem>();

  for (const rep of inMemoryReports) {
    const key = normalizeTargetKey(rep.suspectWalletOrUrl);
    const uniqueCount = targetReportersMap.get(key)?.size ?? 1;
    const existing = grouped.get(key);

    if (!existing) {
      grouped.set(key, {
        target: rep.suspectWalletOrUrl,
        targetType: rep.targetType,
        reportersCount: uniqueCount,
        safetyScore: Math.max(2, 26 - (uniqueCount - 1) * 4),
        reason: rep.summary,
        lastUpdated: rep.incidentDate,
      });
    } else {
      existing.reportersCount = uniqueCount;
      existing.safetyScore = Math.max(2, 26 - (uniqueCount - 1) * 4);
      if (rep.incidentDate > existing.lastUpdated) {
        existing.lastUpdated = rep.incidentDate;
      }
    }
  }

  return Array.from(grouped.values());
}

export function getServerRegistrySnapshot(): RegistrySummaryItem[] {
  return buildRegistrySummary();
}

export async function GET() {
  return NextResponse.json(
    {
      reports: inMemoryReports,
      count: inMemoryReports.length,
      registrySummary: buildRegistrySummary(),
    },
    { status: 200 }
  );
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as IncomingReportPayload;
    const suspect = sanitizeText(body.suspectWalletOrUrl ?? "", 200);
    const summary = sanitizeText(body.summary ?? "", 800);

    if (!suspect || !summary) {
      return NextResponse.json(
        { error: "suspectWalletOrUrl and summary are required" },
        { status: 400 }
      );
    }

    const rawUsername = sanitizeText(body.reporterUsername ?? "", 64);
    const rawUid = sanitizeText(body.reporterUid ?? "", 128);
    const authToken = sanitizeText(body.authToken ?? "", 256);

    const hasVerifiedPiIdentity = Boolean(rawUsername && rawUid && authToken.length >= 6);
    const effectiveUsername = rawUsername || "guest_preview";

    const reporterKey = hasVerifiedPiIdentity
      ? `pi_uid:${rawUid}`
      : rawUsername
        ? `pi_user:${rawUsername.toLowerCase()}`
        : `guest_session:${req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local"}`;

    const targetKey = normalizeTargetKey(suspect);

    const existingSet = targetReportersMap.get(targetKey) ?? new Set<string>();
    const isNewReporterForTarget = !existingSet.has(reporterKey);
    existingSet.add(reporterKey);
    targetReportersMap.set(targetKey, existingSet);

    const cleanDate = sanitizeText(body.incidentDate ?? "", 20);
    const validDate = /^\d{4}-\d{2}-\d{2}$/.test(cleanDate)
      ? cleanDate
      : new Date().toISOString().slice(0, 10);

    const cleanTxHash = sanitizeText(body.txHash ?? "", 120) || undefined;
    const reportId = `TM-${Date.now().toString().slice(-6)}`;

    const record: StoredReportRecord = {
      reportId,
      targetType: body.targetType === "url" ? ("url" as const) : ("wallet" as const),
      suspectWalletOrUrl: suspect,
      incidentDate: validDate,
      txHash: cleanTxHash,
      summary,
      reporterUsername: effectiveUsername,
      reporterKey,
      verifiedIdentity: hasVerifiedPiIdentity,
      createdAt: new Date().toISOString(),
    };

    inMemoryReports.unshift(record);

    return NextResponse.json(
      {
        ok: true,
        report: record,
        isNewReporterForTarget,
        uniqueReportersCount: existingSet.size,
        totalReportsCount: inMemoryReports.length,
        registrySummary: buildRegistrySummary(),
      },
      { status: 201 }
    );
  } catch {
    return NextResponse.json(
      { error: "Invalid report payload" },
      { status: 400 }
    );
  }
}
