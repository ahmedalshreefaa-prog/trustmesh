import { NextResponse } from "next/server";
import { evaluateCombinedTransaction } from "@/lib/threat-engine";
import { inspectWalletOnChain, isValidPiWalletAddress } from "@/lib/pi-chain";
import type { RiskLevel } from "@/types/security";

interface ScanRequestBody {
  target?: string;
  memo?: string;
  isAr?: boolean;
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as ScanRequestBody;
    const rawTarget = (body.target ?? "").trim();
    const rawMemo = (body.memo ?? "").trim();
    const isAr = body.isAr !== false;

    if (!rawTarget && !rawMemo) {
      return NextResponse.json(
        { error: "target or memo is required" },
        { status: 400 }
      );
    }

    const baseEval = evaluateCombinedTransaction({
      walletOrUrl: rawTarget,
      memoText: rawMemo,
      isAr,
    });

    let extraRisk = 0;
    const chainReasons: string[] = [];
    let chainMeta: {
      isValidWallet: boolean;
      existsOnChain: boolean;
      horizonReachable: boolean;
      rpcReachable: boolean;
      horizonEndpointUsed: string | null;
      rpcEndpointUsed: string | null;
      lastModifiedLedger?: number;
      homeDomain?: string;
      suspiciousMemosCount: number;
      recentTxCount: number;
    } | null = null;

    if (rawTarget && isValidPiWalletAddress(rawTarget)) {
      const inspection = await inspectWalletOnChain(rawTarget, isAr);

      chainMeta = {
        isValidWallet: inspection.isValidAddress,
        existsOnChain: inspection.existsOnChain,
        horizonReachable: inspection.horizonReachable,
        rpcReachable: inspection.rpcReachable,
        horizonEndpointUsed: inspection.horizonEndpointUsed,
        rpcEndpointUsed: inspection.rpcEndpointUsed,
        lastModifiedLedger: inspection.lastModifiedLedger,
        homeDomain: inspection.homeDomain,
        suspiciousMemosCount: inspection.suspiciousMemosFound.length,
        recentTxCount: inspection.recentTransactions.length,
      };

      chainReasons.push(...inspection.signals);

      if (inspection.suspiciousMemosFound.length > 0) {
        extraRisk += Math.min(35, inspection.suspiciousMemosFound.length * 18);
      }

      if (inspection.flags?.authClawbackEnabled) {
        extraRisk += 15;
        chainReasons.push(
          isAr
            ? "مفعّل على الحساب خاصية Clawback — انتبه لشروط المصدر والأصل."
            : "Account has Clawback enabled — verify issuer and asset terms carefully."
        );
      }
    }

    const mergedScore = Math.min(100, Math.max(0, baseEval.result.score + extraRisk));
    const mergedSafetyScore = Math.max(0, 100 - mergedScore);

    let mergedRiskLevel: RiskLevel = baseEval.result.riskLevel;
    if (mergedScore >= 70) {
      mergedRiskLevel = "malicious";
    } else if (mergedScore >= 35) {
      mergedRiskLevel = "suspicious";
    } else if (
      rawTarget ||
      rawMemo
    ) {
      mergedRiskLevel = baseEval.result.riskLevel === "unknown" ? "safe" : baseEval.result.riskLevel;
    }

    const combinedReasons = Array.from(
      new Set([...baseEval.result.reasons, ...chainReasons])
    );

    return NextResponse.json(
      {
        ...baseEval.result,
        score: mergedScore,
        safetyScore: mergedSafetyScore,
        riskLevel: mergedRiskLevel,
        reasons: combinedReasons,
        reportersMatched: baseEval.reportersMatched,
        chain: chainMeta,
        verifiedAt: new Date().toISOString(),
      },
      { status: 200 }
    );
  } catch {
    return NextResponse.json(
      { error: "Failed to process scan request" },
      { status: 400 }
    );
  }
}
