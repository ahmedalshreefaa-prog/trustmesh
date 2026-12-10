import { NextResponse } from "next/server";
import type { MemoAlertItem } from "@/types/security";
import { isValidPiWalletAddress } from "@/lib/pi-chain";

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

async function verifyPiOfficialToken(authHeader: string | null): Promise<boolean> {
  const token = (authHeader || "").replace(/^Bearer\s+/i, "").trim();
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

async function fetchWithTimeout(url: string, timeoutMs = 4500): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { signal: controller.signal, cache: "no-store" });
  } finally {
    clearTimeout(timer);
  }
}

function normalizeAssetType(rawType: unknown): "native" | "custom" {
  return rawType === "custom" ? "custom" : "native";
}

function evaluateMemo(memo: string, isAr: boolean): string | null {
  const trimmed = memo.trim();
  if (!trimmed) return null;
  const lower = trimmed.toLowerCase();

  if (
    /https?:\/\/|www\.|t\.me\/|bit\.ly\/|tinyurl\.com\/|\.(xyz|top|click|shop|tk|ml|ga|cf|gq|pw|icu|rest)\b/i.test(
      lower
    )
  ) {
    return isAr
      ? "رابط أو نطاق خارجي/مختصر مشبوه داخل حقل Memo"
      : "Suspicious external/shortened link or domain inside Memo";
  }

  if (
    /(claim|bonus|airdrop|unlock|seed|passphrase|private\s*key|verify\s*wallet|kyc\s*reward|free\s*pi|migration\s*claim)/i.test(
      lower
    )
  ) {
    return isAr
      ? "عبارة استدراج أو مطالبة شائعة في رسائل التصيد"
      : "Phishing lure or reward/migration claim wording in Memo";
  }

  if (/(pi-network|minepi|pinet|piwallet)[a-z0-9-]*\.(com|net|org|io|app|site|online)/i.test(lower)) {
    return isAr
      ? "اسم نطاق داخل Memo يحاكي علامة Pi وقد يكون منتحلاً"
      : "Spoofed Pi-lookalike domain referenced inside Memo";
  }

  return null;
}

export async function GET(req: Request) {
  const isAuthorized = await verifyPiOfficialToken(req.headers.get("authorization"));
  if (!isAuthorized) {
    return NextResponse.json(
      { error: "Authentication required: valid Pi Browser session is mandatory." },
      { status: 401 }
    );
  }

  const { searchParams } = new URL(req.url);
  const wallet = (searchParams.get("wallet") ?? "").trim();
  const isAr = (searchParams.get("lang") ?? "ar") !== "en";

  if (!wallet) {
    return NextResponse.json({ alerts: [] as MemoAlertItem[] }, { status: 200 });
  }

  if (!isValidPiWalletAddress(wallet)) {
    return NextResponse.json(
      {
        error: isAr
          ? "صيغة عنوان محفظة Pi غير صالحة (يجب أن تبدأ بـ G أو M)."
          : "Invalid Pi wallet address format (must start with G or M).",
        alerts: [] as MemoAlertItem[],
      },
      { status: 400 }
    );
  }

  const horizonBase = (
    process.env.PI_HORIZON_URL || "https://api.mainnet.minepi.com"
  ).replace(/\/+$/, "");

  try {
    const paymentsRes = await fetchWithTimeout(
      `${horizonBase}/accounts/${encodeURIComponent(wallet)}/payments?limit=10&order=desc`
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
            const txRes = await fetchWithTimeout(
              `${horizonBase}/transactions/${encodeURIComponent(rec.transaction_hash)}`
            );
            if (txRes.ok) {
              const txJson = (await txRes.json()) as HorizonTransactionRecord;
              if (txJson.memo_type && txJson.memo_type !== "none" && txJson.memo) {
                memoText = txJson.memo;
              }
            }
          } catch {
            // تجاهل فشل جلب تفاصيل المعاملة الفرعية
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
          suspiciousReason: evaluateMemo(memoText, isAr),
        };
      })
    );

    return NextResponse.json({ alerts }, { status: 200 });
  } catch {
    return NextResponse.json({ alerts: [] as MemoAlertItem[] }, { status: 200 });
  }
}
