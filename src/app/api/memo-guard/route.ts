// Updated: 2026-12-10
import { NextRequest, NextResponse } from "next/server";
import type { MemoAlertItem } from "@/types/security";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const HORIZON_MAINNET = "https://api.mainnet.minepi.com";

interface MemoGuardPayload {
  wallet: string;
  inspectedTransactions: number;
  suspiciousCount: number;
  alerts: MemoAlertItem[];
}

function isValidWallet(val: string): boolean {
  return /^G[A-Z2-7]{55}$/.test(val.trim()) || /^M[A-Z2-7]{68}$/.test(val.trim());
}

function inspectMemo(memo: string): {
  suspicious: boolean;
  risk: "high" | "medium" | "low";
  reasonAr: string;
  reasonEn: string;
} {
  const clean = memo.trim();
  const hasLink =
    /(https?:\/\/|www\.|[a-z0-9-]+\.(com|net|org|io|xyz|app|co|me|site|online|top|vip|link|claim|live|web|info))\b/i.test(
      clean
    );
  const isOfficial =
    /\b(minepi\.com|pi\.app|pinet\.com|socialchain\.app)\b/i.test(clean);

  if (hasLink && !isOfficial) {
    return {
      suspicious: true,
      risk: "high",
      reasonAr: "رسالة Memo تحتوي على رابط خارجي غير رسمي قد يُستخدم للتصيّد.",
      reasonEn: "Memo contains an unverified external phishing link.",
    };
  }

  const hasBait =
    /(passphrase|24\s*words?|seed\s*phrase|claim\s*(your\s*)?(pi|reward|bonus|airdrop)|kyc\s*(reward|bonus|verify)|عبارة\s*المرور|مكافأة)/i.test(
      clean
    );

  if (hasBait) {
    return {
      suspicious: true,
      risk: "high",
      reasonAr: "رسالة Memo تحتوي على عبارات استدراج أو انتحال مكافآت رسمية.",
      reasonEn: "Memo contains deceptive reward/impersonation phrasing.",
    };
  }

  return {
    suspicious: false,
    risk: "low",
    reasonAr: "رسالة طبيعية بدون مؤشرات تصيّد.",
    reasonEn: "Benign memo without phishing indicators.",
  };
}

function buildMemoAlert(params: {
  id: string;
  txHash: string;
  createdAt: string;
  from: string;
  to: string;
  amount: string;
  memoText: string;
  risk: "high" | "medium" | "low";
  reasonAr: string;
  reasonEn: string;
}): MemoAlertItem {
  return params as unknown as MemoAlertItem;
}

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const wallet = (searchParams.get("wallet") || "").trim();

    if (!isValidWallet(wallet)) {
      return NextResponse.json(
        { error: "Invalid Pi wallet address." },
        { status: 400 }
      );
    }

    const txRes = await fetch(
      `${HORIZON_MAINNET}/accounts/${encodeURIComponent(
        wallet
      )}/transactions?order=desc&limit=50`,
      { cache: "no-store" }
    );

    const alerts: MemoAlertItem[] = [];
    let inspectedTransactions = 0;

    if (txRes.ok) {
      const payload = await txRes.json();
      const records: Array<Record<string, unknown>> =
        payload?._embedded?.records || [];
      inspectedTransactions = records.length;

      for (const rec of records) {
        const memoText = typeof rec.memo === "string" ? rec.memo.trim() : "";
        if (!memoText) continue;

        const check = inspectMemo(memoText);
        if (check.suspicious) {
          alerts.push(
            buildMemoAlert({
              id: String(rec.id || rec.hash || crypto.randomUUID()),
              txHash: String(rec.hash || ""),
              createdAt: String(rec.created_at || new Date().toISOString()),
              from: String(rec.source_account || wallet),
              to: wallet,
              amount: "Pi",
              memoText,
              risk: check.risk,
              reasonAr: check.reasonAr,
              reasonEn: check.reasonEn,
            })
          );
        }
      }
    }

    const response: MemoGuardPayload = {
      wallet,
      inspectedTransactions,
      suspiciousCount: alerts.length,
      alerts,
    };

    return NextResponse.json(response);
  } catch {
    return NextResponse.json(
      { error: "Failed to inspect wallet memos." },
      { status: 500 }
    );
  }
}
