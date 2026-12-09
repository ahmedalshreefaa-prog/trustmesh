import type { MemoAlertItem } from "@/types/security";

const PRIMARY_HORIZON_URL = (
  process.env.PI_HORIZON_URL || "https://api.mainnet.minepi.com"
).replace(/\/+$/, "");

const FALLBACK_HORIZON_URLS = [
  "https://horizon.stellar.org",
].map((u) => u.replace(/\/+$/, ""));

const RPC_ENDPOINTS = [process.env.PI_RPC_URL]
  .filter((u): u is string => Boolean(u && u.trim()))
  .map((u) => u.replace(/\/+$/, ""));

export interface LiveChainCheckResult {
  isValidWallet: boolean;
  isMuxedWallet: boolean;
  existsOnChain: boolean;
  horizonReachable: boolean;
  rpcReachable: boolean;
  horizonEndpointUsed: string | null;
  isPrimaryPiHorizon: boolean;
  rpcEndpointUsed: string | null;
  lastModifiedLedger?: number;
  homeDomain?: string;
  suspiciousMemosCount: number;
  recentTxCount: number;
  sampleMemos: MemoAlertItem[];
  reasons: string[];
}

export function isStellarLikeWallet(address: string): boolean {
  const trimmed = address.trim();
  return /^G[A-Z2-7]{55}$/.test(trimmed);
}

export function isMuxedWalletAddress(address: string): boolean {
  const trimmed = address.trim();
  return /^M[A-Z2-7]{68}$/.test(trimmed);
}

export function isValidPiWalletAddress(address: string): boolean {
  return isStellarLikeWallet(address) || isMuxedWalletAddress(address);
}

function detectSuspiciousMemo(memo: string | null, isAr: boolean): string | null {
  if (!memo || !memo.trim()) return null;
  const lower = memo.toLowerCase();

  if (
    /https?:\/\/|www\.|t\.me\/|bit\.ly\/|tinyurl\.com\/|\.(xyz|top|click|shop|tk|ml|ga|cf|gq|pw|icu|rest)\b/i.test(
      lower
    )
  ) {
    return isAr
      ? "يحتوي Memo على رابط أو نطاق خارجي/مختصر مشبوه"
      : "Memo contains a suspicious link, shortener, or external domain";
  }

  if (
    /(claim|bonus|airdrop|unlock|seed|passphrase|private\s*key|verify\s*wallet|kyc\s*reward|free\s*pi|migration\s*claim)/i.test(
      lower
    )
  ) {
    return isAr
      ? "يحتوي Memo على عبارة استدراج أو مطالبة شائعة في هجمات التصيد"
      : "Memo contains phishing lure or reward/migration claim wording";
  }

  if (/(pi-network|minepi|pinet|piwallet)[a-z0-9-]*\.(com|net|org|io|app|site|online)/i.test(lower)) {
    return isAr
      ? "يحتوي Memo على اسم نطاق يحاكي علامة Pi وقد يكون منتحلاً"
      : "Memo references a Pi-lookalike domain that may be spoofing";
  }

  return null;
}

function normalizeAssetType(rawType: unknown): "native" | "custom" {
  return rawType === "custom" ? "custom" : "native";
}

async function fetchWithTimeout(
  url: string,
  init?: RequestInit,
  timeoutMs = 4500
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      ...init,
      signal: controller.signal,
      cache: "no-store",
    });
  } finally {
    clearTimeout(timer);
  }
}

export async function inspectWalletOnChain(
  rawWallet: string,
  isAr: boolean
): Promise<LiveChainCheckResult> {
  const wallet = rawWallet.trim();
  const isStandardAccount = isStellarLikeWallet(wallet);
  const isMuxedWallet = isMuxedWalletAddress(wallet);
  const isValidWallet = isStandardAccount || isMuxedWallet;
  const reasons: string[] = [];

  let horizonReachable = false;
  let horizonEndpointUsed: string | null = null;
  let isPrimaryPiHorizon = false;
  let existsOnChain = false;
  let lastModifiedLedger: number | undefined;
  let homeDomain: string | undefined;
  let recentTxCount = 0;
  let sampleMemos: MemoAlertItem[] = [];

  if (!isValidWallet) {
    reasons.push(
      isAr
        ? "صيغة العنوان لا تطابق مفاتيح G... (56 حرفاً) أو عناوين M... (69 حرفاً)."
        : "Address does not match standard G... (56-char) or muxed M... (69-char) format."
    );
  } else if (isMuxedWallet) {
    reasons.push(
      isAr
        ? "العنوان بصيغة Muxed (يبدأ بـ M)؛ يُنصح بمطابقة الحساب الأساسي والـ Memo بعناية قبل الإرسال."
        : "Address is a muxed account (M...); verify base account and Memo carefully before sending."
    );
  }

  const candidateHorizons: Array<{ url: string; primary: boolean }> = [
    { url: PRIMARY_HORIZON_URL, primary: true },
    ...FALLBACK_HORIZON_URLS.filter((u) => u !== PRIMARY_HORIZON_URL).map((url) => ({
      url,
      primary: false,
    })),
  ];

  for (const candidate of candidateHorizons) {
    try {
      if (isStandardAccount) {
        const accRes = await fetchWithTimeout(
          `${candidate.url}/accounts/${encodeURIComponent(wallet)}`
        );
        horizonReachable = true;
        horizonEndpointUsed = candidate.url;
        isPrimaryPiHorizon = candidate.primary;

        if (accRes.ok) {
          existsOnChain = true;
          const accJson = (await accRes.json()) as {
            last_modified_ledger?: number;
            home_domain?: string;
          };
          lastModifiedLedger = accJson.last_modified_ledger;
          homeDomain = accJson.home_domain;

          try {
            const txRes = await fetchWithTimeout(
              `${candidate.url}/accounts/${encodeURIComponent(wallet)}/transactions?limit=10&order=desc`
            );
            if (txRes.ok) {
              const txJson = (await txRes.json()) as {
                _embedded?: {
                  records?: Array<{
                    id: string;
                    created_at: string;
                    source_account: string;
                    asset_type?: string;
                    memo?: string;
                    memo_type?: string;
                  }>;
                };
              };
              const txRecords = txJson._embedded?.records ?? [];
              recentTxCount = txRecords.length;
              sampleMemos = txRecords.map((tx): MemoAlertItem => {
                const memoStr = tx.memo_type && tx.memo_type !== "none" ? tx.memo ?? "" : "";
                return {
                  txId: tx.id,
                  createdAt: tx.created_at,
                  fromAccount: tx.source_account,
                  amount: "On-chain tx",
                  assetType: normalizeAssetType(tx.asset_type),
                  memo: memoStr,
                  suspiciousReason: detectSuspiciousMemo(memoStr, isAr),
                };
              });
            }
          } catch {
            // تجاهل خطأ جلب سجل المعاملات الفرعية
          }

          if (candidate.primary) {
            break;
          }
        } else if (accRes.status === 404) {
          existsOnChain = false;
          if (candidate.primary) {
            break;
          }
        }
      } else {
        const rootRes = await fetchWithTimeout(`${candidate.url}/`);
        if (rootRes.ok) {
          horizonReachable = true;
          horizonEndpointUsed = candidate.url;
          isPrimaryPiHorizon = candidate.primary;
          if (candidate.primary) {
            break;
          }
        }
      }
    } catch {
      // تجربة المنفذ التالي
    }
  }

  let rpcReachable = false;
  let rpcEndpointUsed: string | null = null;

  for (const rpcUrl of RPC_ENDPOINTS) {
    try {
      const rpcRes = await fetchWithTimeout(rpcUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          jsonrpc: "2.0",
          id: 1,
          method: "getHealth",
        }),
      });
      if (rpcRes.ok) {
        rpcReachable = true;
        rpcEndpointUsed = rpcUrl;
        break;
      }
    } catch {
      // تجربة نقطة RPC التالية
    }
  }

  if (isStandardAccount) {
    if (existsOnChain) {
      reasons.push(
        isAr
          ? `الحساب نشط ومموّل على السلسلة (${horizonEndpointUsed ?? "Horizon"}${!isPrimaryPiHorizon ? " - مصدر احتياطي" : ""}).`
          : `Account is active and funded on-chain (${horizonEndpointUsed ?? "Horizon"}${!isPrimaryPiHorizon ? " - fallback" : ""}).`
      );
      if (homeDomain) {
        reasons.push(
          isAr ? `النطاق المرتبط بالحساب: ${homeDomain}` : `Associated home domain: ${homeDomain}`
        );
      }
    } else if (horizonReachable) {
      reasons.push(
        isAr
          ? "العنوان بصيغة صحيحة لكنه غير مموّل أو غير مُفعّل على السلسلة حالياً."
          : "Address format is valid, but the account is unfunded/inactive on-chain."
      );
    }
  }

  const suspiciousMemosCount = sampleMemos.filter((m) => Boolean(m.suspiciousReason)).length;
  if (suspiciousMemosCount > 0) {
    reasons.push(
      isAr
        ? `تم رصد ${suspiciousMemosCount} معاملة حديثة تحتوي على Memo مشبوه.`
        : `Detected ${suspiciousMemosCount} recent transaction(s) with suspicious Memo.`
    );
  }

  if (!horizonReachable && !rpcReachable) {
    reasons.push(
      isAr
        ? "تعذر الوصول المباشر لنقاط Horizon/RPC في هذه اللحظة؛ الاعتماد على الفحص التحليلي والسجل الموثق فقط."
        : "Direct Horizon/RPC endpoints were unreachable; relying on analytical engine and verified registry only."
    );
  }

  return {
    isValidWallet,
    isMuxedWallet,
    existsOnChain,
    horizonReachable,
    rpcReachable,
    horizonEndpointUsed,
    isPrimaryPiHorizon,
    rpcEndpointUsed,
    lastModifiedLedger,
    homeDomain,
    suspiciousMemosCount,
    recentTxCount,
    sampleMemos,
    reasons,
  };
}
