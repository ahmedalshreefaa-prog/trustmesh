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

const inMemoryReports: Array<{
  reportId: string;
  targetType: "wallet" | "url";
  suspectWalletOrUrl: string;
  incidentDate: string;
  txHash?: string;
  summary: string;
  reporterUsername: string;
  createdAt: string;
}> = [];

export async function GET() {
  return NextResponse.json(
    {
      reports: inMemoryReports,
      count: inMemoryReports.length,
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

    const reportId = `TM-${Date.now().toString().slice(-6)}`;
    const record = {
      reportId,
      targetType: body.targetType === "url" ? ("url" as const) : ("wallet" as const),
      suspectWalletOrUrl: suspect,
      incidentDate: (body.incidentDate ?? "").trim() || new Date().toISOString().slice(0, 10),
      txHash: (body.txHash ?? "").trim() || undefined,
      summary,
      reporterUsername: (body.reporterUsername ?? "guest_preview").trim(),
      createdAt: new Date().toISOString(),
    };

    inMemoryReports.unshift(record);

    return NextResponse.json(
      {
        ok: true,
        report: record,
        totalCount: inMemoryReports.length,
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
