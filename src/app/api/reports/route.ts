import { NextResponse } from "next/server";

interface IncomingReportPayload {
  targetType?: "wallet" | "url";
  suspectWalletOrUrl?: string;
  incidentDate?: string;
  txHash?: string;
  summary?: string;
  reporterUsername?: string;
  reporterUid?: string;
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
    const suspect = (body.suspectWalletOrUrl ?? "").trim();
    const summary = (body.summary ?? "").trim();

    if (!suspect || !summary) {
      return NextResponse.json(
        { error: "suspectWalletOrUrl and summary are required" },
        { status: 400 }
      );
    }

    const username = (body.reporterUsername ?? "guest_preview").trim() || "guest_preview";
    const uid = (body.reporterUid ?? "").trim();
    const reporterKey = uid ? `uid:${uid}` : `user:${username.toLowerCase()}`;
    const targetKey = normalizeTargetKey(suspect);

    const existingSet = targetReportersMap.get(targetKey) ?? new Set<string>();
    const isNewReporterForTarget = !existingSet.has(reporterKey);
    existingSet.add(reporterKey);
    targetReportersMap.set(targetKey, existingSet);

    const reportId = `TM-${Date.now().toString().slice(-6)}`;
    const record: StoredReportRecord = {
      reportId,
      targetType: body.targetType === "url" ? ("url" as const) : ("wallet" as const),
      suspectWalletOrUrl: suspect,
      incidentDate: (body.incidentDate ?? "").trim() || new Date().toISOString().slice(0, 10),
      txHash: (body.txHash ?? "").trim() || undefined,
      summary,
      reporterUsername: username,
      reporterKey,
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
