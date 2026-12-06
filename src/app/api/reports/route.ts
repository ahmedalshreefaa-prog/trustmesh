import { NextRequest, NextResponse } from "next/server";
import type { TheftEvidenceReport } from "@/types/security";

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      reporterUsername?: string;
      reporterUid?: string;
      incidentDate?: string;
      suspectWalletOrUrl?: string;
      txHash?: string;
      summary?: string;
    };

    const suspectTarget = body.suspectWalletOrUrl?.trim();
    const summary = body.summary?.trim();

    if (!suspectTarget || !summary) {
      return NextResponse.json(
        { error: "يرجى إدخال عنوان المحفظة أو الرابط المشبوه ووصف مختصر للواقعة." },
        { status: 400 }
      );
    }

    const nowIso = new Date().toISOString();
    const randomSuffix = Math.random().toString(36).slice(2, 8).toUpperCase();

    const report: TheftEvidenceReport = {
      reportId: `TM-${Date.now()}-${randomSuffix}`,
      reporterUsername: body.reporterUsername?.trim() || "guest_preview",
      reporterUid: body.reporterUid?.trim() || "unverified",
      incidentDate: body.incidentDate?.trim() || nowIso.slice(0, 10),
      suspectWalletOrUrl: suspectTarget,
      txHash: body.txHash?.trim() || undefined,
      summary,
      createdAt: nowIso,
    };

    return NextResponse.json({ report }, { status: 201 });
  } catch {
    return NextResponse.json(
      { error: "تعذر إنشاء تقرير الأدلة حاليًا." },
      { status: 500 }
    );
  }
}
