import { NextResponse } from "next/server";
import { inspectWalletOnChain, isValidPiWalletAddress } from "@/lib/pi-chain";
import { evaluateCombinedTransaction, type RegistryTargetInput } from "@/lib/threat-engine";

interface ScanRequestBody {
  target?: string;
  memo?: string;
  isAr?: boolean;
  authToken?: string;
}

interface StoredReportSlim {
  suspectWalletOrUrl?: string;
  reporterUid?: string;
}

const UPSTASH_URL = (process.env.UPSTASH_REDIS_REST_URL || "").trim().replace(/\/+$/, "");
const UPSTASH_TOKEN = (process.env.UPSTASH_REDIS_REST_TOKEN || "").trim();
const REDIS_REPORTS_KEY = "trustmesh:verified_reports:v1";

async function verifyPiOfficialToken(accessToken: string): Promise<boolean> {
  const token = accessToken.trim();
  if (!token || token.length < 10) return false;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 6000);
  try {
    const res = await fetch("https://api.minepi.com/v2/me", {
      method: "GET",
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: "application/json",
      },
      signal: controller.signal,
      cache: "no-store",
    });
    clearTimeout(timer);
    if (!res.ok) return false;
    const json = (await res.json()) as { uid?: string; username?: string };
    return Boolean(json.uid && json.username);
  } catch {
    clearTimeout(timer);
    return false;
  }
}

async function fetchServerVerifiedRegistry(): Promise<RegistryTargetInput[]> {
  if (!UPSTASH_URL || !UPSTASH_TOKEN) return [];

  try {
    const res = await fetch(UPSTASH_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${UPSTASH_TOKEN}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(["LRANGE", REDIS_REPORTS_KEY, 0, 499]),
      cache: "no-store",
    });
    if (!res.ok) return [];

    const json = (await res.json()) as { result?: unknown };
    if (!Array.isArray(json.result)) return [];

    const grouped = new Map<string, { target: string; uids: Set<string> }>();

    for (const raw of json.result) {
      if (typeof raw !== "string") continue;
      try {
        const rec = JSON.parse(raw) as StoredReportSlim;
        const target = (rec.suspectWalletOrUrl || "").trim();
        const uid = (rec.reporterUid || "").trim();
        if (!target || !uid) continue;

        const key = target.toLowerCase();
        const existing = grouped.get(key);
        if (!existing) {
          grouped.set(key, { target, uids: new Set([uid]) });
        } else {
          existing.uids.add(uid);
        }
      } catch {
        // تجاهل سجل غير صالح
      }
    }

    return Array.from(grouped.values()).map((entry) => ({
      target: entry.target,
      reportersCount: entry.uids.size,
    }));
  } catch {
    return [];
  }
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as ScanRequestBody;
    const authToken = (body.authToken ?? "").trim();

    const isAuthorized = await verifyPiOfficialToken(authToken);
    if (!isAuthorized) {
      return NextResponse.json(
        { error: "Authentication required: valid Pi Browser session is mandatory." },
        { status: 401 }
      );
    }

    const rawTarget = (body.target ?? "").trim();
    const rawMemo = (body.memo ?? "").trim();
    const isAr = body.isAr !== false;

    if (!rawTarget && !rawMemo) {
      return NextResponse.json(
        { error: "Target or memo is required" },
        { status: 400 }
      );
    }

    const serverRegistry = await fetchServerVerifiedRegistry();

    const baseEval = evaluateCombinedTransaction({
      walletOrUrl: rawTarget,
      memoText: rawMemo,
      registry: serverRegistry,
      isAr,
    });

    let chainMeta = null;
    const extraReasons: string[] = [];
    let adjustedScore = baseEval.result.score;

    if (rawTarget && isValidPiWalletAddress(rawTarget)) {
      const chainCheck = await inspectWalletOnChain(rawTarget, isAr);
      chainMeta = {
        isValidWallet: chainCheck.isValidWallet,
        isMuxedWallet: chainCheck.isMuxedWallet,
        existsOnChain: chainCheck.existsOnChain,
        horizonReachable: chainCheck.horizonReachable,
        rpcReachable: chainCheck.rpcReachable,
        horizonEndpointUsed: chainCheck.horizonEndpointUsed,
        rpcEndpointUsed: chainCheck.rpcEndpointUsed,
        lastModifiedLedger: chainCheck.lastModifiedLedger,
        homeDomain: chainCheck.homeDomain,
        suspiciousMemosCount: chainCheck.suspiciousMemosCount,
        recentTxCount: chainCheck.recentTxCount,
      };

      for (const r of chainCheck.reasons) {
        if (!extraReasons.includes(r)) {
          extraReasons.push(r);
        }
      }

      if (chainCheck.suspiciousMemosCount > 0) {
        adjustedScore = Math.min(100, adjustedScore + 20);
      }
    }

    const mergedReasons = Array.from(
      new Set([...baseEval.result.reasons, ...extraReasons])
    );

    const adjustedRiskLevel =
      adjustedScore >= 70
        ? ("malicious" as const)
        : adjustedScore >= 35
          ? ("suspicious" as const)
          : ("safe" as const);

    const adjustedSafetyScore = Math.max(0, 100 - adjustedScore);

    return NextResponse.json(
      {
        ...baseEval.result,
        score: adjustedScore,
        riskLevel: adjustedRiskLevel,
        safetyScore: adjustedSafetyScore,
        reportersMatched: baseEval.reportersMatched,
        reasons: mergedReasons,
        verifiedAt: new Date().toISOString(),
        chain: chainMeta,
      },
      { status: 200 }
    );
  } catch {
    return NextResponse.json(
      { error: "Invalid scan payload" },
      { status: 400 }
    );
  }
}
