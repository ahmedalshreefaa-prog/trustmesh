import { NextResponse } from "next/server";
import { inspectWalletOnChain, isValidPiWalletAddress } from "@/lib/pi-chain";
import { evaluateCombinedTransaction, type RegistryTargetInput } from "@/lib/threat-engine";

interface ScanRequestBody {
  target?: string;
  memo?: string;
  isAr?: boolean;
  registry?: RegistryTargetInput[];
}

const DEFAULT_REGISTRY: RegistryTargetInput[] = [
  {
    target: "GCK7...49PQ",
    reportersCount: 4,
    safetyScore: 14,
    reasonAr: "بلاغات متعددة عن إرسال تحويلات صغيرة مع روابط Memo احتيالية.",
    reasonEn: "Multiple reports of micro-transfers paired with phishing Memo links.",
  },
  {
    target: "https://pi-claim-bonus.example",
    reportersCount: 7,
    safetyScore: 6,
    reasonAr: "نطاق يستخدم عبارات مطالبة مكافآت وهمية لاستدراج المستخدمين.",
    reasonEn: "Domain uses fake reward claim lures commonly seen in phishing.",
  },
];

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as ScanRequestBody;
    const rawTarget = (body.target ?? "").trim();
    const rawMemo = (body.memo ?? "").trim();
    const isAr = body.isAr !== false;
    const registry =
      Array.isArray(body.registry) && body.registry.length > 0
        ? body.registry
        : DEFAULT_REGISTRY;

    if (!rawTarget && !rawMemo) {
      return NextResponse.json(
        { error: "Target or memo is required" },
        { status: 400 }
      );
    }

    const baseEval = evaluateCombinedTransaction({
      walletOrUrl: rawTarget,
      memoText: rawMemo,
      registry,
      isAr,
    });

    let chainMeta = null;
    const extraReasons: string[] = [];
    let adjustedScore = baseEval.result.score;

    if (rawTarget) {
      const chainCheck = await inspectWalletOnChain(rawTarget, isAr);
      chainMeta = {
        isValidWallet: chainCheck.isValidWallet,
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

      if (isValidPiWalletAddress(rawTarget) && chainCheck.suspiciousMemosCount > 0) {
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
