import { NextRequest, NextResponse } from "next/server";
import type { MemoAlertItem } from "@/types/security";

interface HorizonPaymentRecord {
  id: string;
  created_at: string;
  from?: string;
  amount?: string;
  asset_type?: string;
  transaction_hash?: string;
}

interface HorizonTransactionResponse {
  memo?: string;
  memo_type?: string;
}

function isValidPublicAddress(address: string): boolean {
  return /^G[A-Z2-7]{55}$/.test(address.trim());
}

function detectSuspiciousMemo(memo: string | null, amountStr: string): string | null {
  const numAmount = Number.parseFloat(amountStr || "0");
  const reasons: string[] = [];

  if (!Number.isNaN(numAmount) && numAmount > 0 && numAmount <= 0.01) {
    reasons.push("تحويل بمبلغ ضئيل جدًا (Dust) قد يُستخدم لجذب الانتباه أو اختبار المحفظة.");
  }

  if (memo) {
    const lower = memo.toLowerCase();
    const phishingPatterns = [
      "http",
      "https",
      ".com",
      ".net",
      ".xyz",
      "claim",
      "free",
      "airdrop",
      "passphrase",
      "verify",
      "unlock",
      "support",
    ];

    if (phishingPatterns.some((pattern) => lower.includes(pattern))) {
      reasons.push("نص الـ Memo يحتوي على رابط أو عبارة دعائية/احتيالية محتملة.");
    }
  }

  return reasons.length > 0 ? reasons.join(" | ") : null;
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as { walletAddress?: string };
    const walletAddress = body.walletAddress?.trim();

    if (!walletAddress || !isValidPublicAddress(walletAddress)) {
      return NextResponse.json(
        { error: "يرجى إدخال عنوان محفظة صالح يبدأ بحرف G وطوله 56 حرفًا." },
        { status: 400 }
      );
    }

    const horizonBase =
      process.env.HORIZON_API_URL?.trim() || "https://api.mainnet.minepi.com";
    const paymentsUrl = `${horizonBase.replace(/\/$/, "")}/accounts/${walletAddress}/payments?order=desc&limit=10`;

    const paymentsRes = await fetch(paymentsUrl, {
      headers: { Accept: "application/json" },
      cache: "no-store",
    });

    if (!paymentsRes.ok) {
      return NextResponse.json({
        walletAddress,
        alerts: [] as MemoAlertItem[],
        note: "تعذر جلب سجل المعاملات من Horizon حاليًا أو أن العنوان لم يستقبل معاملات بعد.",
      });
    }

    const paymentsJson = (await paymentsRes.json()) as {
      _embedded?: { records?: HorizonPaymentRecord[] };
    };
    const records = paymentsJson._embedded?.records ?? [];

    const alerts: MemoAlertItem[] = await Promise.all(
      records.map(async (rec) => {
        let memoText: string | null = null;

        if (rec.transaction_hash) {
          try {
            const txRes = await fetch(
              `${horizonBase.replace(/\/$/, "")}/transactions/${rec.transaction_hash}`,
              { headers: { Accept: "application/json" }, cache: "no-store" }
            );
            if (txRes.ok) {
              const txData = (await txRes.json()) as HorizonTransactionResponse;
              if (txData.memo && txData.memo_type && txData.memo_type !== "none") {
                memoText = txData.memo;
              }
            }
          } catch {
            memoText = null;
          }
        }

        const amount = rec.amount ?? "0";
        return {
          txId: rec.id,
          createdAt: rec.created_at,
          fromAccount: rec.from ?? "غير معروف",
          amount,
          assetType: rec.asset_type ?? "native",
          memo: memoText,
          suspiciousReason: detectSuspiciousMemo(memoText, amount),
        };
      })
    );

    return NextResponse.json({
      walletAddress,
      alerts,
    });
  } catch {
    return NextResponse.json(
      { error: "حدث خطأ أثناء فحص معاملات الـ Memo." },
      { status: 500 }
    );
  }
}
