import { NextResponse } from "next/server";
import { evaluateCombinedTransaction } from "@/lib/threat-engine";

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      target?: string;
      memo?: string;
      isAr?: boolean;
    };

    const evaluated = evaluateCombinedTransaction({
      walletOrUrl: body.target ?? "",
      memoText: body.memo ?? "",
      registry: [],
      isAr: Boolean(body.isAr),
    });

    return NextResponse.json(
      {
        ...evaluated.result,
        safetyScore: evaluated.safetyScore,
        reportersMatched: evaluated.reportersMatched,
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
