// Updated: 2026-12-10
import { NextRequest, NextResponse } from "next/server";
import { getRedisClient } from "@/lib/redis";
import type {
  MemoFinding,
  RegistrySummaryItem,
  RiskLevel,
  ThreatScanResult,
} from "@/types/security";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const HORIZON_MAINNET = "https://api.mainnet.minepi.com";
const REGISTRY_KEY = "trustmesh:registry:v2";
const STATS_SCANS_KEY = "trustmesh:stats:scans";

// Official Pi Network Domains & Protected Addresses
const OFFICIAL_DOMAINS = [
  "minepi.com",
  "pi.app",
  "pinet.com",
  "socialchain.app",
  "blockexplorer.minepi.com",
  "developers.minepi.com",
];

const OFFICIAL_WHITELISTED_WALLETS = new Set<string>([
  // Known Pi Core Team / Ecosystem public system accounts can be added here
]);

function isValidPiPublicKey(value: string): {
  valid: boolean;
  isMuxed: boolean;
} {
  const trimmed = value.trim();
  if (/^G[A-Z2-7]{55}$/.test(trimmed)) {
    return { valid: true, isMuxed: false };
  }
  if (/^M[A-Z2-7]{68}$/.test(trimmed)) {
    return { valid: true, isMuxed: true };
  }
  return { valid: false, isMuxed: false };
}

function extractHostname(rawUrl: string): string | null {
  try {
    const normalized = /^https?:\/\//i.test(rawUrl)
      ? rawUrl
      : `https://${rawUrl}`;
    const parsed = new URL(normalized);
    return parsed.hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    return null;
  }
}

function isOfficialDomain(hostname: string): boolean {
  return OFFICIAL_DOMAINS.some(
    (domain) => hostname === domain || hostname.endsWith(`.${domain}`)
  );
}

/**
 * Context-aware Memo classification to eliminate false positives on normal payment memos.
 */
function classifyMemoContent(
  memo: string,
  amountPi?: number
): {
  suspicious: boolean;
  category: "phishing_link" | "impersonation" | "dusting_spam" | "benign";
  explanationAr: string;
  explanationEn: string;
  weight: number;
} {
  const clean = memo.trim();
  if (!clean) {
    return {
      suspicious: false,
      category: "benign",
      explanationAr: "لا توجد رسالة مرفقة.",
      explanationEn: "No memo attached.",
      weight: 0,
    };
  }

  const lower = clean.toLowerCase();

  // 1. Check for external URLs or deceptive domains inside Memo
  const urlPattern =
    /(https?:\/\/|www\.|[a-z0-9-]+\.(com|net|org|io|xyz|app|co|me|site|online|top|vip|link|claim|live|web|info))\b/i;
  if (urlPattern.test(clean)) {
    const matchedDomain = clean.match(
      /([a-z0-9-]+(?:\.[a-z0-9-]+)+)/i
    )?.[1]?.toLowerCase();
    if (matchedDomain && isOfficialDomain(matchedDomain)) {
      return {
        suspicious: false,
        category: "benign",
        explanationAr: `تحتوي الرسالة على نطاق رسمي موثق (${matchedDomain}).`,
        explanationEn: `Memo references an official verified domain (${matchedDomain}).`,
        weight: 0,
      };
    }
    return {
      suspicious: true,
      category: "phishing_link",
      explanationAr:
        "تحتوي رسالة المعاملة (Memo) على رابط خارجي غير رسمي قد يُستخدم للتصيّد وسرقة عبارة المرور.",
      explanationEn:
        "Transaction Memo contains an unverified external link commonly used in phishing attacks.",
      weight: 45,
    };
  }

  // 2. Check for impersonation / fake airdrop / passphrase bait keywords
  const impersonationPatterns = [
    /passphrase/i,
    /24\s*words?/i,
    /seed\s*phrase/i,
    /claim\s*(your\s*)?(pi|reward|bonus|airdrop)/i,
    /pi\s*core\s*team/i,
    /kyc\s*(reward|bonus|unlock|verify)/i,
    /mainnet\s*(bonus|airdrop|claim|unlock)/i,
    /free\s*\d+\s*pi/i,
    /عبارة\s*المرور/,
    /مكافأة\s*(باي|الكورتيم|التوثيق)/,
    /استلم\s*(مكافأة|عملات)/,
  ];

  if (impersonationPatterns.some((rx) => rx.test(clean))) {
    return {
      suspicious: true,
      category: "impersonation",
      explanationAr:
        "تحتوي رسالة المعاملة على عبارات استدراج أو انتحال صفة مكافآت رسمية (Phishing Bait).",
      explanationEn:
        "Transaction Memo uses deceptive reward/impersonation phrasing (Phishing Bait).",
      weight: 40,
    };
  }

  // 3. Check for tiny Dusting spam with promotional/call-to-action text
  if (
    typeof amountPi === "number" &&
    amountPi > 0 &&
    amountPi <= 0.001 &&
    (lower.includes("visit") ||
      lower.includes("win") ||
      lower.includes("bonus") ||
      lower.includes("gift") ||
      lower.includes("http") ||
      clean.length >= 28)
  ) {
    return {
      suspicious: true,
      category: "dusting_spam",
      explanationAr:
        "تحويل بمبلغ ضئيل جداً (Dusting) مرفق برسالة ترويجية لاستدراج المستلم.",
      explanationEn:
        "Micro-amount dusting transfer paired with unsolicited promotional Memo text.",
      weight: 25,
    };
  }

  // 4. Otherwise, treat as benign user/merchant reference memo (order ID, note, greeting)
  return {
    suspicious: false,
    category: "benign",
    explanationAr:
      "رسالة معاملة طبيعية (رقم مرجعي أو ملاحظة دفع) خالية من الروابط أو عبارات الاستدراج.",
    explanationEn:
      "Standard payment reference/note Memo with no phishing links or impersonation cues.",
    weight: 0,
  };
}

export async function POST(req: NextRequest) {
  try {
    // 1. استخراج الداتا الأول عشان نستخدم isAr في رسائل الخطأ
    const body = await req.json();
    const rawTarget = typeof body?.target === "string" ? body.target.trim() : "";
    const rawMemo = typeof body?.memo === "string" ? body.memo.trim() : "";
    const isAr = Boolean(body?.isAr);

    // 2. 🛡️ TrustMesh Security Check: Pi Auth Token
    const authHeader = req.headers.get("authorization");
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return NextResponse.json(
        { 
          error: isAr 
            ? "غير مصرح: يرجى تسجيل الدخول عبر Pi Browser." 
            : "Unauthorized: Missing Pi Auth Token." 
        },
        { status: 401 }
      );
    }

    const token = authHeader.split(" ")[1];
    
    // 3. Verify the token with Pi API
    const piMeRes = await fetch("https://api.minepi.com/v2/me", {
      headers: { Authorization: `Bearer ${token}` },
      cache: "no-store",
    });

    if (!piMeRes.ok) {
      return NextResponse.json(
        { 
          error: isAr 
            ? "غير مصرح: جلسة الدخول غير صالحة." 
            : "Unauthorized: Invalid Pi Auth Token." 
        },
        { status: 401 }
      );
    }
    // ==========================================
    // End of Security Check
    // ==========================================

    if (!rawTarget && !rawMemo) {
      return NextResponse.json(
        {
          error: isAr
            ? "يرجى إدخال عنوان محفظة Pi أو رابط أو نص Memo للفحص."
            : "Please enter a Pi wallet address, URL, or Memo text to scan.",
        },
        { status: 400 }
      );
    }

    const redis = getRedisClient();
    if (redis) {
      void redis.incr(STATS_SCANS_KEY).catch(() => {});
    }

    const walletCheck = isValidPiPublicKey(rawTarget);
    const hostname = !walletCheck.valid && rawTarget ? extractHostname(rawTarget) : null;

    let targetType: ThreatScanResult["targetType"] = "unknown";
    if (walletCheck.valid) targetType = "wallet";
    else if (hostname && hostname.includes(".")) targetType = "url";
    else if (rawMemo) targetType = "memo";

    const reasons: string[] = [];
    const memoFindings: MemoFinding[] = [];
    let threatScore = 0;

    // 1. Official Whitelist Check
    if (
      (targetType === "wallet" && OFFICIAL_WHITELISTED_WALLETS.has(rawTarget)) ||
      (targetType === "url" && hostname && isOfficialDomain(hostname))
    ) {
      reasons.push(
        isAr
          ? "✅ هذا العنوان/النطاق تابع للقائمة الرسمية المعتمدة لشبكة Pi Network."
          : "✅ This address/domain belongs to the official verified Pi Network whitelist."
      );
      const safeResponse: ThreatScanResult = {
        target: rawTarget || rawMemo,
        targetType,
        riskLevel: "safe",
        score: 0,
        safetyScore: 100,
        isOfficialWhitelisted: true,
        reasons,
        scoreBreakdown: {
          onChainWeight: 50,
          communityWeight: 40,
          accountAgeWeight: 10,
        },
        chain: null,
      };
      return NextResponse.json(safeResponse);
    }

    // 2. Standalone Memo Analysis (if user pasted a Memo text)
    if (rawMemo) {
      const memoCheck = classifyMemoContent(rawMemo);
      if (memoCheck.suspicious) {
        threatScore += memoCheck.weight;
        reasons.push(isAr ? memoCheck.explanationAr : memoCheck.explanationEn);
      } else {
        reasons.push(isAr ? memoCheck.explanationAr : memoCheck.explanationEn);
      }
    }

    // 3. Domain / Phishing URL Analysis
    if (targetType === "url" && hostname) {
      const piLookalike =
        /(pi|minepi|pinet|pi-network|piwallet|pichain|pi-kyc|pi-bonus)/i.test(
          hostname
        ) && !isOfficialDomain(hostname);

      if (piLookalike) {
        threatScore += 75;
        reasons.push(
          isAr
            ? `🚨 نطاق انتحال هوية (Typosquatting): النطاق "${hostname}" يستخدم اسم Pi خارج النطاقات الرسمية المعتمدة (minepi.com / pinet.com).`
            : `🚨 Impersonation Domain: "${hostname}" mimics Pi Network outside official domains (minepi.com / pinet.com).`
        );
      } else {
        reasons.push(
          isAr
            ? `تم فحص النطاق "${hostname}" — تأكد دائماً من عدم إدخال عبارة المرور في أي موقع خارج محفظة Pi الرسمية.`
            : `Scanned domain "${hostname}" — never enter your passphrase outside the official Pi Wallet.`
        );
      }
    }

    // 4. Community Verified Registry Lookup (Upstash Redis)
    let communityPenalty = 0;
    if (redis && rawTarget) {
      const normalizedKey =
        targetType === "url" && hostname ? hostname : rawTarget;
      const registryEntry = await redis.hget<RegistrySummaryItem>(
        REGISTRY_KEY,
        normalizedKey
      );

      if (registryEntry && registryEntry.reportersCount > 0) {
        if (registryEntry.verificationStatus === "on_chain_verified") {
          communityPenalty = Math.min(65, 45 + registryEntry.verifiedReportersCount * 10);
          threatScore += communityPenalty;
          reasons.push(
            isAr
              ? `🚨 يوجد ${registryEntry.reportersCount} بلاغ موثق على هذا الهدف مدعوماً بأدلة معاملات حقيقية على البلوكشين.`
              : `🚨 ${registryEntry.reportersCount} report(s) recorded against this target, backed by verified on-chain transaction evidence.`
          );
        } else if (registryEntry.verificationStatus === "community_verified") {
          communityPenalty = Math.min(55, 35 + registryEntry.reportersCount * 8);
          threatScore += communityPenalty;
          reasons.push(
            isAr
              ? `⚠️ أبلغ ${registryEntry.reportersCount} من الرواد الموثقين عن هذا الهدف في سجل TrustMesh.`
              : `⚠️ Flagged by ${registryEntry.reportersCount} verified Pioneer(s) in the TrustMesh registry.`
          );
        } else {
          // Pending single report without on-chain proof yet: cautious warning only (prevents defamation)
          communityPenalty = 18;
          threatScore += communityPenalty;
          reasons.push(
            isAr
              ? `ℹ️ يوجد بلاغ فردي قيد المراجعة المجتمعية (لم يُؤكَّد بدليل بلوكشين بعد — يُنصح بالحذر).`
              : `ℹ️ 1 community report is currently pending verification (unconfirmed on-chain — exercise normal caution).`
          );
        }
      } else {
        reasons.push(
          isAr
            ? "لم تُرصد بلاغات احتيال مؤكدة مسجلة ضد هذا الإدخال في سجل TrustMesh."
            : "No confirmed scam reports found for this target in the TrustMesh registry."
        );
      }
    }

    // 5. Deep Live Horizon Scan (up to 200 transactions) for Pi Wallets
    let chainDetails: ThreatScanResult["chain"] = null;
    if (targetType === "wallet") {
      try {
        const accountRes = await fetch(
          `${HORIZON_MAINNET}/accounts/${encodeURIComponent(rawTarget)}`,
          { cache: "no-store" }
        );

        if (accountRes.status === 404) {
          threatScore += 15;
          reasons.push(
            isAr
              ? "⚠️ المحفظة غير مُفعّلة بعد على شبكة Pi الرئيسية (Unfunded / Not found on Mainnet)."
              : "⚠️ Wallet is not yet activated/funded on Pi Mainnet."
          );
          chainDetails = {
            isValidWallet: true,
            isMuxedWallet: walletCheck.isMuxed,
            existsOnChain: false,
            horizonReachable: true,
            rpcReachable: true,
            horizonEndpointUsed: HORIZON_MAINNET,
            rpcEndpointUsed: null,
            suspiciousMemosCount: 0,
            benignMemosCount: 0,
            recentTxCount: 0,
          };
        } else if (accountRes.ok) {
          const accountData = await accountRes.json();
          const txRes = await fetch(
            `${HORIZON_MAINNET}/accounts/${encodeURIComponent(
              rawTarget
            )}/transactions?order=desc&limit=200`,
            { cache: "no-store" }
          );

          let recentTxCount = 0;
          let suspiciousMemosCount = 0;
          let benignMemosCount = 0;
          let maxMemoWeight = 0;
          const detectedCategories = new Set<string>();

          if (txRes.ok) {
            const txPayload = await txRes.json();
            const records: Array<Record<string, unknown>> =
              txPayload?._embedded?.records || [];
            recentTxCount = records.length;

            for (const tx of records) {
              const memoVal = typeof tx.memo === "string" ? tx.memo.trim() : "";
              if (!memoVal) continue;

              const analysis = classifyMemoContent(memoVal);
              if (analysis.suspicious) {
                suspiciousMemosCount += 1;
                maxMemoWeight = Math.max(maxMemoWeight, analysis.weight);
                detectedCategories.add(
                  isAr ? analysis.explanationAr : analysis.explanationEn
                );

                if (memoFindings.length < 5) {
                  memoFindings.push({
                    txHash: String(tx.hash || ""),
                    createdAt: String(tx.created_at || ""),
                    amount: "N/A",
                    from: String(tx.source_account || rawTarget),
                    to: rawTarget,
                    memoText: memoVal,
                    category: analysis.category,
                    explanationAr: analysis.explanationAr,
                    explanationEn: analysis.explanationEn,
                  });
                }
              } else {
                benignMemosCount += 1;
              }
            }
          }

          if (suspiciousMemosCount > 0) {
            const chainPenalty = Math.min(
              50,
              maxMemoWeight + Math.min(15, suspiciousMemosCount * 3)
            );
            threatScore += chainPenalty;
            reasons.push(
              isAr
                ? `🚨 تم فحص ${recentTxCount} معاملة على السلسلة ورصد ${suspiciousMemosCount} معاملة تحتوي على Memo احتيالي:`
                : `🚨 Scanned ${recentTxCount} on-chain transactions and detected ${suspiciousMemosCount} suspicious Memo(s):`
            );
            for (const catReason of detectedCategories) {
              reasons.push(`• ${catReason}`);
            }
          } else {
            reasons.push(
              isAr
                ? `✅ الحساب نشط ومموّل على شبكة Pi الرئيسية (تم فحص ${recentTxCount} معاملة — ${benignMemosCount} رسالة Memo طبيعية، ولا توجد أنماط تصيّد).`
                : `✅ Active funded Pi Mainnet account (scanned ${recentTxCount} transactions — ${benignMemosCount} benign Memo(s), zero phishing patterns).`
            );
          }

          chainDetails = {
            isValidWallet: true,
            isMuxedWallet: walletCheck.isMuxed,
            existsOnChain: true,
            horizonReachable: true,
            rpcReachable: true,
            horizonEndpointUsed: HORIZON_MAINNET,
            rpcEndpointUsed: null,
            lastModifiedLedger: Number(accountData?.last_modified_ledger || 0),
            homeDomain:
              typeof accountData?.home_domain === "string"
                ? accountData.home_domain
                : undefined,
            suspiciousMemosCount,
            benignMemosCount,
            recentTxCount,
          };
        }
      } catch {
        reasons.push(
          isAr
            ? "تعذر الوصول اللحظي إلى خادم Horizon، تم الاعتماد على سجل البلاغات والتحليل المحلي."
            : "Live Horizon endpoint temporarily unreachable; relied on verified registry and static checks."
        );
      }
    }

    const clampedThreat = Math.max(0, Math.min(100, Math.round(threatScore)));
    const safetyScore = 100 - clampedThreat;

    let riskLevel: RiskLevel = "safe";
    if (safetyScore < 50) riskLevel = "malicious";
    else if (safetyScore < 85) riskLevel = "suspicious";

    const responsePayload: ThreatScanResult = {
      target: rawTarget || rawMemo,
      targetType,
      riskLevel,
      score: clampedThreat,
      safetyScore,
      reasons,
      scoreBreakdown: {
        onChainWeight: 50,
        communityWeight: 40,
        accountAgeWeight: 10,
      },
      memoFindings,
      chain: chainDetails,
    };

    return NextResponse.json(responsePayload);
  } catch {
    return NextResponse.json(
      { error: "Invalid scan request payload." },
      { status: 400 }
    );
  }
}
