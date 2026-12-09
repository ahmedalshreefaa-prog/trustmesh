import type { MemoAlertItem } from "@/types/security";

const HORIZON_ENDPOINTS = [
  process.env.PI_HORIZON_URL,
  "https://api.mainnet.minepi.com",
  "https://horizon.stellar.org",
].filter((u): u is string => Boolean(u && u.trim()));

const RPC_ENDPOINTS = [
  process.env.PI_RPC_URL,
  "https://soroban-testnet.stellar.org",
].filter((u): u is string => Boolean(u && u.trim()));

export interface LiveChainCheckResult {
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
  sampleMemos: MemoAlertItem[];
  reasons: string[];
}

export function isStellarLikeWallet(address: string): boolean {
  const trimmed = address.trim();
  return /^G[A-Z2-7]{55}$/.test(trimmed);
}

export function isValidPiWalletAddress(address: string): boolean {
  return isStellarLikeWallet(address);
}

function detectSuspiciousMemo(memo: string | null, isAr: boolean): string | null {
  if (!memo || !memo.trim()) return null;
  const lower = memo.toLowerCase();
  if (/https?:\/\/|www\.|\.(xyz|top|click|shop|tk|ml|ga|cf|gq)\b/i.test(lower)) {
    return isAr
      ? "يحتوي Memo على رابط أو نطاق خارجي مشبوه"
      : "Memo contains a suspicious link or external domain";
  }
  if (/(claim|bonus|airdrop|unlock|seed|passphrase|verify\s*wallet)/i.test(lower)) {
    return isAr
      ? "يحتوي Memo على عبارة استدراج أو مطالبة شائعة في التصيد"
      : "Memo contains phishing/claim lure wording";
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
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

export async function inspectWalletOnChain(
  rawWallet: string,
  isAr: boolean
): Promise<LiveChainCheckResult> {
  const wallet = rawWallet.trim();
  const isValidWallet = isStellarLikeWallet(wallet);
  const reasons: string[] = [];

  let horizonReachable = false;
  let horizonEndpointUsed: string | null = null;
  let existsOnChain = false;
  let lastModifiedLedger: number | undefined;
  let homeDomain: string | undefined;
  let recentTxCount = 0;
  let sampleMemos: MemoAlertItem[] = [];

  if (!isValidWallet) {
    reasons.push(
      isAr
        ? "صيغة عنوان المحفظة لا تطابق بنية مفاتيح G... القياسية (56 حرفاً)."
        : "Wallet address does not match standard G... public key format (56 chars)."
    );
  }

  for (const base of HORIZON_ENDPOINTS) {
    const cleanBase = base.replace(/\/+$/, "");
    try {
      if (isValidWallet) {
        const accRes = await fetchWithTimeout(
          `${cleanBase}/accounts/${encodeURIComponent(wallet)}`
        );
        horizonReachable = true;
        horizonEndpointUsed = cleanBase;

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
              `${cleanBase}/accounts/${encodeURIComponent(wallet)}/transactions?limit=8&order=desc`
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
            // تجاهل خطأ جلب المعاملات الفرعية
          }
          break;
        } else if (accRes.status === 404) {
          existsOnChain = false;
          break;
        }
      } else {
        const rootRes = await fetchWithTimeout(`${cleanBase}/`);
        if (rootRes.ok) {
          horizonReachable = true;
          horizonEndpointUsed = cleanBase;
          break;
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

  if (isValidWallet) {
    if (existsOnChain) {
      reasons.push(
        isAr
          ? `الحساب نشط ومموّل على السلسلة (${horizonEndpointUsed ?? "Horizon"}).`
          : `Account is active and funded on-chain (${horizonEndpointUsed ?? "Horizon"}).`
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
        ? "تعذر الوصول المباشر لنقاط Horizon/RPC في هذه اللحظة؛ تم الاعتماد على الفحص التحليلي والسجل."
        : "Direct Horizon/RPC endpoints were unreachable; fell back to analytical & registry signals."
    );
  }

  return {
    isValidWallet,
    existsOnChain,
    horizonReachable,
    rpcReachable,
    horizonEndpointUsed,
    rpcEndpointUsed,
    lastModifiedLedger,
    homeDomain,
    suspiciousMemosCount,
    recentTxCount,
    sampleMemos,
    reasons,
  };
}
