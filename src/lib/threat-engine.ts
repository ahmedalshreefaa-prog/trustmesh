import type { RiskLevel, ThreatScanResult } from "@/types/security";

export interface RegistryTargetInput {
  target: string;
  reportersCount: number;
}

export interface EvaluateTransactionInput {
  walletOrUrl: string;
  memoText: string;
  registry: RegistryTargetInput[];
  isAr: boolean;
}

export interface EvaluatedTransactionOutput {
  result: ThreatScanResult;
  safetyScore: number;
  reportersMatched: number;
}

function detectTargetType(value: string): "wallet" | "url" | "memo" {
  const trimmed = value.trim();
  if (/^https?:\/\//i.test(trimmed) || /\.[a-z]{2,}(\/|$)/i.test(trimmed)) {
    return "url";
  }
  if (/^G[A-Z2-7]{10,55}$/.test(trimmed) || trimmed.includes("...")) {
    return "wallet";
  }
  return "memo";
}

export function evaluateCombinedTransaction(
  input: EvaluateTransactionInput
): EvaluatedTransactionOutput {
  const cleanTarget = input.walletOrUrl.trim();
  const cleanMemo = input.memoText.trim();
  const isAr = input.isAr;

  const combinedText = `${cleanTarget} ${cleanMemo}`.trim();
  if (!combinedText) {
    return {
      result: {
        target: isAr ? "غير محدد" : "Unspecified",
        targetType: "memo",
        riskLevel: "unknown",
        score: 50,
        reasons: [
          isAr
            ? "أدخل عنوان محفظة أو رابطاً أو نص Memo للتحقق قبل التنفيذ."
            : "Enter a wallet address, URL, or Memo text to check before transacting.",
        ],
        checkedAt: new Date().toISOString(),
      },
      safetyScore: 50,
      reportersMatched: 0,
    };
  }

  let riskScore = 10;
  const reasons: string[] = [];
  let reportersMatched = 0;

  const matchedRegistry = cleanTarget
    ? input.registry.find(
        (item) =>
          item.target.toLowerCase() === cleanTarget.toLowerCase() ||
          cleanTarget.toLowerCase().includes(item.target.toLowerCase()) ||
          (item.target.includes("...") &&
            cleanTarget.toLowerCase().startsWith(item.target.split("...")[0].toLowerCase()))
      )
    : undefined;

  if (matchedRegistry) {
    reportersMatched = matchedRegistry.reportersCount;
    const registryPenalty = Math.min(75, 45 + matchedRegistry.reportersCount * 5);
    riskScore += registryPenalty;
    reasons.push(
      isAr
        ? `الهدف مسجل في سجل البلاغات (${matchedRegistry.reportersCount} رائد أبلغوا عنه).`
        : `Target is present in the flagged registry (${matchedRegistry.reportersCount} reporter(s)).`
    );
  }

  const lowerAll = combinedText.toLowerCase();

  if (/\bhttp:\/\//i.test(combinedText)) {
    riskScore += 20;
    reasons.push(
      isAr
        ? "يحتوي على رابط HTTP غير مشفر بدلاً من HTTPS."
        : "Contains an unencrypted HTTP link instead of HTTPS."
    );
  }

  if (/https?:\/\/|www\.|\.(xyz|top|click|shop|tk|ml|ga|cf|gq)\b/i.test(lowerAll)) {
    riskScore += 30;
    reasons.push(
      isAr
        ? "تم رصد رابط أو نطاق خارجي في المعاملة أو الـ Memo — تحقق جيداً قبل فتحه أو التحويل."
        : "Detected an external link or domain in the target or Memo — verify carefully before acting."
    );
  }

  if (
    /(claim\s*(bonus|reward|pi|airdrop)|seed\s*phrase|passphrase|private\s*key|unlock\s*wallet|verify\s*account)/i.test(
      lowerAll
    )
  ) {
    riskScore += 45;
    reasons.push(
      isAr
        ? "تتضمن البيانات عبارات استدراج أو مطالبة شائعة في محاولات التصيد والاحتيال."
        : "Includes claim/lure or credential-harvesting wording commonly seen in phishing."
    );
  }

  if (reasons.length === 0) {
    reasons.push(
      isAr
        ? "لم تظهر مؤشرات تصيد أو روابط مشبوهة أو بلاغات مسجلة على هذا الإدخال."
        : "No phishing lures, suspicious links, or registry reports matched this input."
    );
  }

  const finalScore = Math.max(0, Math.min(100, riskScore));
  const safetyScore = Math.max(0, 100 - finalScore);

  const riskLevel: RiskLevel =
    finalScore >= 70 ? "malicious" : finalScore >= 35 ? "suspicious" : "safe";

  const targetType = detectTargetType(cleanTarget || cleanMemo);

  return {
    result: {
      target: cleanTarget || cleanMemo,
      targetType,
      riskLevel,
      score: finalScore,
      safetyScore,
      reportersMatched,
      reasons,
      checkedAt: new Date().toISOString(),
    },
    safetyScore,
    reportersMatched,
  };
}
