import { NextResponse } from "next/server";
import type { MemoAlertItem } from "@/types/security";

interface HorizonPaymentRecord {
  id: string;
  created_at: string;
  from?: string;
  source_account?: string;
  amount?: string;
  asset_type?: string;
  transaction_hash?: string;
}

interface HorizonTransactionRecord {
  memo?: string;
  memo_type?: string;
}

function normalizeAssetType(rawType: unknown): "native" | "custom" {
  return rawType === "custom" ? "custom" : "native";
}

function evaluateMemo(memo: string): string | null {
  const trimmed = memo.trim();
  if (!trimmed) return null;
  const lower = trimmed.toLowerCase();

  if (/https?:\/\/|www\.|\.(xyz|top|click|shop|tk|ml|ga|cf|gq)\b/i.test(lower)) {
    return "رابط أو نطاق خارجي مشبوه داخل حقل Memo";
  }
  if (/(claim|bonus|airdrop|unlock|seed|passphrase|verify\s*wallet)/i.test(lower)) {
    return "عبارة استدراج أو مطالبة شائعة في رسائل التصيد";
  }
  return null;
}

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const wallet = (searchParams.get("wallet") ?? "").trim();

  if (!wallet) {
    return NextResponse.json({ alerts: [] as MemoAlertItem[] }, { status: 200 });
  }

  const horizonBase = (
    process.env.PI_HORIZON_URL || "https://api.mainnet.minepi.com"
  ).replace(/\/+$/, "");

  try {
    const paymentsRes = await fetch(
      `${horizonBase}/accounts/${encodeURIComponent(wallet)}/payments?limit=10&order=desc`,
      { cache: "no-store" }
    );

    if (!paymentsRes.ok) {
      return NextResponse.json({ alerts: [] as MemoAlertItem[] }, { status: 200 });
    }

    const paymentsJson = (await paymentsRes.json()) as {
      _embedded?: { records?: HorizonPaymentRecord[] };
    };
    const records = paymentsJson._embedded?.records ?? [];

    const alerts: MemoAlertItem[] = await Promise.all(
      records.map(async (rec): Promise<MemoAlertItem> => {
        let memoText = "";

        if (rec.transaction_hash) {
          try {
            const txRes = await fetch(
              `${horizonBase}/transactions/${encodeURIComponent(rec.transaction_hash)}`,
              { cache: "no-store" }
            );
            if (txRes.ok) {
              const txJson = (await txRes.json()) as HorizonTransactionRecord;
              if (txJson.memo_type && txJson.memo_type !== "none" && txJson.memo) {
                memoText = txJson.memo;
              }
            }
          } catch {
            // تجاهل فشل جلب تفاصيل المعاملة
          }
        }

        const assetType = normalizeAssetType(rec.asset_type);
        const amountLabel = rec.amount
          ? `${rec.amount} ${assetType === "native" ? "Pi" : "Asset"}`
          : "On-chain";

        return {
          txId: rec.id,
          createdAt: rec.created_at,
          fromAccount: rec.from || rec.source_account || wallet,
          amount: amountLabel,
          assetType,
          memo: memoText,
          suspiciousReason: evaluateMemo(memoText),
        };
      })
    );

    return NextResponse.json({ alerts }, { status: 200 });
  } catch {
    return NextResponse.json({ alerts: [] as MemoAlertItem[] }, { status: 200 });
  }
}
