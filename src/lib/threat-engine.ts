import type { RiskLevel, ThreatScanResult } from "@/types/security";

export interface RegistryTargetInput {
  target: string;
  reportersCount: number;
}

export function evaluateCombinedTransaction(params: {
  walletOrUrl: string;
  memoText: string;
  registry: RegistryTargetInput[];
  isAr: boolean;
}): {
  result: ThreatScanResult;
  safetyScore: number;
  reportersMatched: number;
} {
  const targetClean = params.walletOrUrl.trim();
  const memoClean = params.memoText.trim();
  const targetLower = targetClean.toLowerCase();
  const memoLower = memoClean.toLowerCase();

  let riskScore = 10;
  const reasons: string[] = [];
  let reportersMatched = 0;

  const matchedFlag = params.registry.find(
    (item) =>
      targetLower &&
      (item.target.toLowerCase() === targetLower ||
        targetLower.includes(item.target.toLowerCase()))
  );

  if (matchedFlag) {
    reportersMatched = matchedFlag.reportersCount;
    riskScore += 75;
    reasons.push(
      params.isAr
        ? `الهدف مسجل في قائمة البلاغات (${matchedFlag.reportersCount} رائد أبلغوا عليه).`
        : `Target matches reported registry (${matchedFlag.reportersCount} reporter(s)).`
    );
  }

  if (!targetClean && !memoClean) {
    return {
      result: {
        target: params.isAr ? "مدخل فارغ" : "Empty input",
        targetType: "url",
        riskLevel: "unknown",
        score: 0,
        reasons: [
          params.isAr
            ? "أدخل عنوان محفظة أو رابطاً أو نص Memo للتحقق قبل المعاملة."
            : "Enter a wallet address, URL, or Memo text to check before transacting.",
        ],
        cached: false,
        checkedAt: new Date().toISOString(),
      },
      safetyScore: 50,
      reportersMatched: 0,
    };
  }

  if (
    targetLower.includes("claim") ||
    targetLower.includes("free-pi") ||
    targetLower.includes("verify-wallet") ||
    targetLower.includes("airdrop") ||
    targetLower.includes("passphrase") ||
    targetLower.includes("seed")
  ) {
    riskScore += 60;
    reasons.push(
      params.isAr
        ? "الرابط أو العنوان يحتوي على كلمات شائعة في صفحات التصيد أو انتحال التحقق."
        : "Target contains keywords commonly used in phishing or fake verification pages."
    );
  } else if (targetLower.startsWith("http://")) {
    riskScore += 25;
    reasons.push(
      params.isAr
        ? "الرابط يستخدم HTTP غير المشفر بدلاً من HTTPS."
        : "Link uses unencrypted HTTP instead of HTTPS."
    );
  }

  const hasUrlInMemo = /https?:\/\/|www\.|\.[a-z]{2,}\//i.test(memoClean);
  const hasScamLureInMemo =
    memoLower.includes("passphrase") ||
    memoLower.includes("seed phrase") ||
    memoLower.includes("claim bonus") ||
    memoLower.includes("free pi") ||
    memoLower.includes("unlock wallet") ||
    memoLower.includes("مطالبة مكافأة") ||
    memoLower.includes("ادخل الباسفريز") ||
    memoLower.includes("كلمات السر");

  if (hasScamLureInMemo) {
    riskScore += 65;
    reasons.push(
      params.isAr
        ? "نص الـ Memo يحتوي على عبارة استدراج أو طلب بيانات/مكافآت مشبوهة."
        : "Memo contains suspicious lure wording or sensitive credential/reward prompts."
    );
  } else if (hasUrlInMemo) {
    riskScore += 45;
    reasons.push(
      params.isAr
        ? "نص الـ Memo يحتوي على رابط خارجي — لا تضغط على روابط داخل الـ Memo من مصادر غير موثوقة."
        : "Memo contains an external link — avoid clicking links inside transaction memos from unknown senders."
    );
  }

  if (reasons.length === 0) {
    reasons.push(
      params.isAr
        ? "لا توجد بلاغات مسجلة ولا روابط أو عبارات استدراج مشبوهة في الـ Memo."
        : "No flagged reports, suspicious links, or phishing prompts found in the Memo."
    );
    if (
      targetClean &&
      !targetClean.startsWith("G") &&
      targetClean.length < 20 &&
      !targetClean.startsWith("http")
    ) {
      riskScore += 20;
      reasons.push(
        params.isAr
          ? "تنبيه: صيغة الإدخال قصيرة أو غير مكتملة — تأكد من صحة العنوان أو الرابط."
          : "Note: Input looks short or incomplete — double-check the address or URL."
      );
    }
  }

  const finalRiskScore = Math.min(100, Math.max(0, riskScore));
  const safetyScore = Math.max(0, 100 - finalRiskScore);

  let riskLevel: RiskLevel = "safe";
  if (finalRiskScore >= 65) {
    riskLevel = "malicious";
  } else if (finalRiskScore >= 30) {
    riskLevel = "suspicious";
  }

  return {
    result: {
      target: targetClean || memoClean,
      targetType: targetClean.startsWith("G") && targetClean.length >= 20 ? "wallet" : "url",
      riskLevel,
      score: finalRiskScore,
      reasons,
      cached: false,
      checkedAt: new Date().toISOString(),
    },
    safetyScore,
    reportersMatched,
  };
}
