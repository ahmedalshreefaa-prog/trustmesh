export interface ChainTransactionSummary {
  id: string;
  createdAt: string;
  sourceAccount: string;
  memo?: string;
  memoType?: string;
  operationCount?: number;
}

export interface ChainAccountInspection {
  isValidAddress: boolean;
  address: string;
  existsOnChain: boolean;
  horizonReachable: boolean;
  rpcReachable: boolean;
  horizonEndpointUsed: string | null;
  rpcEndpointUsed: string | null;
  lastModifiedLedger?: number;
  homeDomain?: string;
  flags?: {
    authRequired?: boolean;
    authRevocable?: boolean;
    authImmutable?: boolean;
    authClawbackEnabled?: boolean;
  };
  recentTransactions: ChainTransactionSummary[];
  suspiciousMemosFound: string[];
  signals: string[];
}

export interface RpcStatusSnapshot {
  reachable: boolean;
  endpointUsed: string | null;
  latestLedger?: number;
  statusText?: string;
}

const DEFAULT_HORIZON_ENDPOINTS = [
  process.env.PI_HORIZON_URL,
  process.env.NEXT_PUBLIC_PI_HORIZON_URL,
  "https://api.mainnet.minepi.com",
  "https://horizon.stellar.org",
].filter((v): v is string => Boolean(v && v.trim().length > 0));

const DEFAULT_RPC_ENDPOINTS = [
  process.env.PI_RPC_URL,
  process.env.NEXT_PUBLIC_PI_RPC_URL,
  "https://soroban-rpc.mainnet.minepi.com",
  "https://soroban-testnet.stellar.org",
].filter((v): v is string => Boolean(v && v.trim().length > 0));

const SUSPICIOUS_MEMO_PATTERNS = [
  /https?:\/\//i,
  /\b(claim|airdrop|bonus|reward|unlock|verify|seed|passphrase|private\s*key)\b/i,
  /\b(pi-?claim|pi-?wallet|pi-?verify|pi-?login|pi-?airdrop)\b/i,
];

export function isValidPiWalletAddress(input: string): boolean {
  const trimmed = input.trim();
  return /^G[A-Z2-7]{55}$/.test(trimmed);
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit = {},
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

export async function probePiRpcStatus(): Promise<RpcStatusSnapshot> {
  for (const endpoint of DEFAULT_RPC_ENDPOINTS) {
    const cleanUrl = endpoint.replace(/\/+$/, "");
    try {
      const res = await fetchWithTimeout(cleanUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          jsonrpc: "2.0",
          id: 1,
          method: "getHealth",
        }),
      });

      if (!res.ok) continue;
      const payload = (await res.json()) as {
        result?: { status?: string; latestLedger?: number };
      };

      let latestLedger = payload.result?.latestLedger;
      if (typeof latestLedger !== "number") {
        try {
          const ledgerRes = await fetchWithTimeout(cleanUrl, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              jsonrpc: "2.0",
              id: 2,
              method: "getLatestLedger",
            }),
          });
          if (ledgerRes.ok) {
            const ledgerJson = (await ledgerRes.json()) as {
              result?: { sequence?: number };
            };
            if (typeof ledgerJson.result?.sequence === "number") {
              latestLedger = ledgerJson.result.sequence;
            }
          }
        } catch {
          // تجاهل في حال عدم دعم getLatestLedger
        }
      }

      return {
        reachable: true,
        endpointUsed: cleanUrl,
        latestLedger,
        statusText: payload.result?.status || "healthy",
      };
    } catch {
      // تجربة نقطة اتصال RPC التالية
    }
  }

  return {
    reachable: false,
    endpointUsed: null,
  };
}

export async function inspectWalletOnChain(
  rawAddress: string,
  isAr = true
): Promise<ChainAccountInspection> {
  const address = rawAddress.trim();
  const valid = isValidPiWalletAddress(address);

  if (!valid) {
    return {
      isValidAddress: false,
      address,
      existsOnChain: false,
      horizonReachable: false,
      rpcReachable: false,
      horizonEndpointUsed: null,
      rpcEndpointUsed: null,
      recentTransactions: [],
      suspiciousMemosFound: [],
      signals: [
        isAr
          ? "العنوان المدخل ليس بصيغة محفظة Pi/Stellar القياسية (G... بطول 56 حرفاً)."
          : "Input does not match a standard Pi/Stellar G-address format (56 chars).",
      ],
    };
  }

  const rpcPromise = probePiRpcStatus();

  let horizonEndpointUsed: string | null = null;
  let existsOnChain = false;
  let lastModifiedLedger: number | undefined;
  let homeDomain: string | undefined;
  let flags: ChainAccountInspection["flags"];
  let horizonReachable = false;
  const recentTransactions: ChainTransactionSummary[] = [];
  const suspiciousMemosFound: string[] = [];
  const signals: string[] = [];

  for (const baseEndpoint of DEFAULT_HORIZON_ENDPOINTS) {
    const cleanBase = baseEndpoint.replace(/\/+$/, "");
    try {
      const accRes = await fetchWithTimeout(
        `${cleanBase}/accounts/${encodeURIComponent(address)}`
      );

      if (accRes.status === 200) {
        horizonReachable = true;
        horizonEndpointUsed = cleanBase;
        existsOnChain = true;

        const accData = (await accRes.json()) as {
          last_modified_ledger?: number;
          home_domain?: string;
          flags?: {
            auth_required?: boolean;
            auth_revocable?: boolean;
            auth_immutable?: boolean;
            auth_clawback_enabled?: boolean;
          };
        };

        lastModifiedLedger = accData.last_modified_ledger;
        homeDomain = accData.home_domain;
        flags = accData.flags
          ? {
              authRequired: accData.flags.auth_required,
              authRevocable: accData.flags.auth_revocable,
              authImmutable: accData.flags.auth_immutable,
              authClawbackEnabled: accData.flags.auth_clawback_enabled,
            }
          : undefined;

        signals.push(
          isAr
            ? `تم التحقق من وجود المحفظة حياً على السلسلة عبر Horizon (${cleanBase}).`
            : `Verified active account on-chain via Horizon (${cleanBase}).`
        );

        if (homeDomain) {
          signals.push(
            isAr
              ? `النطاق المرتبط بالحساب (Home Domain): ${homeDomain}`
              : `Account Home Domain: ${homeDomain}`
          );
        }

        try {
          const txRes = await fetchWithTimeout(
            `${cleanBase}/accounts/${encodeURIComponent(address)}/transactions?limit=8&order=desc`
          );
          if (txRes.ok) {
            const txJson = (await txRes.json()) as {
              _embedded?: {
                records?: Array<{
                  id?: string;
                  created_at?: string;
                  source_account?: string;
                  memo?: string;
                  memo_type?: string;
                  operation_count?: number;
                }>;
              };
            };

            const records = txJson._embedded?.records ?? [];
            for (const rec of records) {
              if (!rec.id) continue;
              const memoVal = typeof rec.memo === "string" ? rec.memo : undefined;
              recentTransactions.push({
                id: rec.id,
                createdAt: rec.created_at || "",
                sourceAccount: rec.source_account || address,
                memo: memoVal,
                memoType: rec.memo_type,
                operationCount: rec.operation_count,
              });

              if (
                memoVal &&
                SUSPICIOUS_MEMO_PATTERNS.some((pat) => pat.test(memoVal))
              ) {
                suspiciousMemosFound.push(memoVal);
              }
            }

            if (suspiciousMemosFound.length > 0) {
              signals.push(
                isAr
                  ? `رصد ${suspiciousMemosFound.length} Memo مشبوه في أحدث معاملات الحساب على السلسلة.`
                  : `Detected ${suspiciousMemosFound.length} suspicious Memo(s) in recent on-chain transactions.`
              );
            }
          }
        } catch {
          // تجاهل فشل قراءة سجل المعاملات الفرعي إذا نجح فحص الحساب
        }

        break;
      }

      if (accRes.status === 404) {
        horizonReachable = true;
        horizonEndpointUsed = cleanBase;
        existsOnChain = false;
        signals.push(
          isAr
            ? `العنوان بصيغة صحيحة لكنه غير مموّل أو غير نشط بعد على السلسلة (${cleanBase}).`
            : `Valid address format, but account is unfunded or not yet active on-chain (${cleanBase}).`
        );
        break;
      }
    } catch {
      // تجربة نقطة Horizon التالية
    }
  }

  if (!horizonReachable) {
    signals.push(
      isAr
        ? "تعذر الوصول الفوري إلى نقاط Horizon؛ تم الاعتماد على قواعد التحقق وبلاغات المجتمع."
        : "Horizon endpoints unreachable; fell back to heuristic & community verification."
    );
  }

  const rpcStatus = await rpcPromise;
  if (rpcStatus.reachable) {
    signals.push(
      isAr
        ? `حالة RPC متصلة (${rpcStatus.endpointUsed})${
            typeof rpcStatus.latestLedger === "number"
              ? ` — أحدث Ledger: #${rpcStatus.latestLedger}`
              : ""
          }.`
        : `RPC online (${rpcStatus.endpointUsed})${
            typeof rpcStatus.latestLedger === "number"
              ? ` — Latest Ledger: #${rpcStatus.latestLedger}`
              : ""
          }.`
    );
  }

  return {
    isValidAddress: true,
    address,
    existsOnChain,
    horizonReachable,
    rpcReachable: rpcStatus.reachable,
    horizonEndpointUsed,
    rpcEndpointUsed: rpcStatus.endpointUsed,
    lastModifiedLedger,
    homeDomain,
    flags,
    recentTransactions,
    suspiciousMemosFound,
    signals,
  };
}
