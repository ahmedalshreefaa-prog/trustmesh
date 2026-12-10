import { NextResponse } from "next/server";
import { isValidPiWalletAddress } from "@/lib/pi-chain";

interface IncomingReportPayload {
  targetType?: "wallet" | "url";
  suspectWalletOrUrl?: string;
  incidentDate?: string;
  txHash?: string;
  summary?: string;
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
  reporterUid: string;
  verifiedIdentity: true;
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

const UPSTASH_URL = (process.env.UPSTASH_REDIS_REST_URL || "").trim().replace(/\/+$/, "");
const UPSTASH_TOKEN = (process.env.UPSTASH_REDIS_REST_TOKEN || "").trim();
const HAS_PERSISTENT_STORE = Boolean(UPSTASH_URL && UPSTASH_TOKEN);

const REDIS_REPORTS_KEY = "trustmesh:verified_reports:v1";
const REDIS_DEDUP_SET_KEY = "trustmesh:reporter_target_pairs:v1";

const memoryReports: StoredReportRecord[] = [];
const memoryDedupPairs = new Set<string>();

function normalizeTargetKey(value: string): string {
  const trimmed = value.trim();
  if (/^https?:\/\//i.test(trimmed)) {
    try {
      const parsed = new URL(trimmed);
      const path = parsed.pathname === "/" ? "" : parsed.pathname.toLowerCase();
      return `${parsed.protocol.toLowerCase()}//${parsed.hostname.toLowerCase()}${path}`;
    } catch {
      return trimmed.toLowerCase();
    }
  }
  return trimmed.toLowerCase();
}

function sanitizeText(value: string, maxLen: number): string {
  return value.replace(/\s+/g, " ").trim().slice(0, maxLen);
}

async function verifyPiOfficialSession(
  accessToken: string
): Promise<{ uid: string; username: string } | null> {
  if (!accessToken || accessToken.length < 10) return null;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 6000);

  try {
    const res = await fetch("https://api.minepi.com/v2/me", {
      method: "GET",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        Accept: "application/json",
      },
      signal: controller.signal,
      cache: "no-store",
    });

    clearTimeout(timer);
    if (!res.ok) return null;

    const data = (await res.json()) as { uid?: string; username?: string };
    const uid = (data.uid ?? "").trim();
    const username = (data.username ?? "").trim();

    if (!uid || !username) return null;
    return { uid, username };
  } catch {
    clearTimeout(timer);
    return null;
  }
}

async function runUpstashCommand(command: unknown[]): Promise<unknown> {
  const res = await fetch(UPSTASH_URL, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${UPSTASH_TOKEN}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(command),
    cache: "no-store",
  });
  if (!res.ok) {
    throw new Error(`Upstash error: ${res.status}`);
  }
  const json = (await res.json()) as { result?: unknown };
  return json.result;
}

async function loadAllReports(): Promise<StoredReportRecord[]> {
  if (!HAS_PERSISTENT_STORE) {
    return memoryReports;
  }

  try {
    const rawList = await runUpstashCommand(["LRANGE", REDIS_REPORTS_KEY, 0, 499]);
    if (!Array.isArray(rawList)) return [];

    const parsed: StoredReportRecord[] = [];
    for (const item of rawList) {
      if (typeof item === "string") {
        try {
          parsed.push(JSON.parse(item) as StoredReportRecord);
        } catch {
          // تجاهل عنصر تالف
        }
      }
    }
    return parsed;
  } catch {
    return memoryReports;
  }
}

async function checkAndReserveReporterPair(pairKey: string): Promise<boolean> {
  if (!HAS_PERSISTENT_STORE) {
    if (memoryDedupPairs.has(pairKey)) return false;
    memoryDedupPairs.add(pairKey);
    return true;
  }

  const added = await runUpstashCommand(["SADD", REDIS_DEDUP_SET_KEY, pairKey]);
  return Number(added) === 1;
}

async function persistNewReport(record: StoredReportRecord): Promise<void> {
  if (!HAS_PERSISTENT_STORE) {
    memoryReports.unshift(record);
    return;
  }

  await runUpstashCommand(["LPUSH", REDIS_REPORTS_KEY, JSON.stringify(record)]);
  await runUpstashCommand(["LTRIM", REDIS_REPORTS_KEY, 0, 999]);
}

function buildRegistrySummary(reports: StoredReportRecord[]): RegistrySummaryItem[] {
  const grouped = new Map<
    string,
    {
      target: string;
      targetType: "wallet" | "url";
      uids: Set<string>;
      reason: string;
      lastUpdated: string;
    }
  >();

  for (const rep of reports) {
    const key = normalizeTargetKey(rep.suspectWalletOrUrl);
    const existing = grouped.get(key);

    if (!existing) {
      grouped.set(key, {
        target: rep.suspectWalletOrUrl,
        targetType: rep.targetType,
        uids: new Set([rep.reporterUid]),
        reason: rep.summary,
        lastUpdated: rep.incidentDate,
      });
    } else {
      existing.uids.add(rep.reporterUid);
      if (rep.incidentDate > existing.lastUpdated) {
        existing.lastUpdated = rep.incidentDate;
      }
    }
  }

  return Array.from(grouped.values()).map((entry) => {
    const count = entry.uids.size;
    return {
      target: entry.target,
      targetType: entry.targetType,
      reportersCount: count,
      safetyScore: Math.max(2, 26 - (count - 1) * 5),
      reason: entry.reason,
      lastUpdated: entry.lastUpdated,
    };
  });
}

export async function GET() {
  const reports = await loadAllReports();
  const publicReports = reports.map(({ reporterUid: _omitUid, ...rest }) => rest);

  return NextResponse.json(
    {
      reports: publicReports,
      count: publicReports.length,
      registrySummary: buildRegistrySummary(reports),
      storageMode: HAS_PERSISTENT_STORE ? "persistent-upstash" : "memory-fallback",
    },
    { status: 200 }
  );
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as IncomingReportPayload;
    const authToken = (body.authToken ?? "").trim();

    const verifiedUser = await verifyPiOfficialSession(authToken);
    if (!verifiedUser) {
      return NextResponse.json(
        {
          error:
            "Authentication required: valid Pi Browser session verified by Pi Platform API is mandatory.",
        },
        { status: 401 }
      );
    }

    const suspect = sanitizeText(body.suspectWalletOrUrl ?? "", 220);
    const summary = sanitizeText(body.summary ?? "", 800);
    const targetType: "wallet" | "url" = body.targetType === "url" ? "url" : "wallet";

    if (!suspect || !summary) {
      return NextResponse.json(
        { error: "suspectWalletOrUrl and summary are required" },
        { status: 400 }
      );
    }

    if (targetType === "wallet" && !isValidPiWalletAddress(suspect)) {
      return NextResponse.json(
        { error: "Invalid Pi wallet address format (must be G... or M...)" },
        { status: 400 }
      );
    }

    if (targetType === "url" && !/^https?:\/\/[^\s/$.?#].[^\s]*$/i.test(suspect)) {
      return NextResponse.json(
        { error: "Invalid URL format (must start with http:// or https://)" },
        { status: 400 }
      );
    }

    const targetKey = normalizeTargetKey(suspect);
    const dedupPairKey = `${verifiedUser.uid}::${targetKey}`;
    const reserved = await checkAndReserveReporterPair(dedupPairKey);

    if (!reserved) {
      return NextResponse.json(
        {
          error:
            "Duplicate report blocked: your verified Pi account has already reported this target.",
        },
        { status: 409 }
      );
    }

    const cleanDate = sanitizeText(body.incidentDate ?? "", 20);
    const validDate = /^\d{4}-\d{2}-\d{2}$/.test(cleanDate)
      ? cleanDate
      : new Date().toISOString().slice(0, 10);

    const cleanTxHash = sanitizeText(body.txHash ?? "", 120) || undefined;
    const reportId = `TM-${Date.now().toString().slice(-6)}`;

    const record: StoredReportRecord = {
      reportId,
      targetType,
      suspectWalletOrUrl: suspect,
      incidentDate: validDate,
      txHash: cleanTxHash,
      summary,
      reporterUsername: verifiedUser.username,
      reporterUid: verifiedUser.uid,
      verifiedIdentity: true,
      createdAt: new Date().toISOString(),
    };

    await persistNewReport(record);
    const allReports = await loadAllReports();
    const { reporterUid: _omitUid, ...safeRecord } = record;

    return NextResponse.json(
      {
        ok: true,
        report: safeRecord,
        totalReportsCount: allReports.length,
        registrySummary: buildRegistrySummary(allReports),
        storageMode: HAS_PERSISTENT_STORE ? "persistent-upstash" : "memory-fallback",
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
