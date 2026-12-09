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

function normalizeComparableTarget(value: string): string {
  const trimmed = value.trim();
  if (/^https?:\/\//i.test(trimmed)) {
    try {
      const parsed = new URL(trimmed);
      const host = parsed.hostname.toLowerCase();
      const path = parsed.pathname === "/" ? "" : parsed.pathname.toLowerCase();
      return `${parsed.protocol.toLowerCase()}//${host}${path}`;
    } catch {
      return trimmed.toLowerCase();
    }
  }
  return trimmed.toLowerCase();
}

function detectTargetType(value: string): "wallet" | "url" | "memo" {
  const trimmed = value.trim();
  if (/^https?:\/\//i.test(trimmed)) {
    return "url";
  }
  if (/^G[A-Z2-7]{55}$/.test(trimmed) || /^M[A-Z2-7]{68}$/.test(trimmed)) {
    return "wallet";
  }
  if (/^[a-z0-9-]+(\.[a-z0-9-]+)+([/?#].*)?$/i.test(trimmed)) {
    return "url";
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

  let riskScore = 0;
  const reasons: string[] = [];
  let reportersMatched = 0;

  const normalizedTarget = cleanTarget ? normalizeComparableTarget(cleanTarget) : "";

  const matchedRegistry = normalizedTarget
    ? input.registry.find(
        (item) => normalizeComparableTarget(item.target) === normalizedTarget
      )
    : undefined;

  if (matchedRegistry && matchedRegistry.reportersCount > 0) {
    reportersMatched = matchedRegistry.reportersCount;
    const registryPenalty = Math.min(80, 50 + matchedRegistry.reportersCount * 6);
    riskScore += registryPenalty;
    reasons.push(
      isAr
        ? `الهدف مسجل في سجل البلاغات الموثق (${matchedRegistry.reportersCount} رائد أبلغوا عنه).`
        : `Target appears in the verified flagged registry (${matchedRegistry.reportersCount} reporter(s)).`
    );
  }

  const lowerAll = combinedText.toLowerCase();

  if (/\bhttp:\/\//i.test(combinedText)) {
    riskScore += 25;
    reasons.push(
      isAr
        ? "يحتوي على رابط HTTP غير مشفر بدلاً من HTTPS."
        : "Contains an unencrypted HTTP link instead of HTTPS."
    );
  }

  if (
    /https?:\/\/|www\.|t\.me\/|bit\.ly\/|tinyurl\.com\/|\.(xyz|top|click|shop|tk|ml|ga|cf|gq|pw|icu|rest)\b/i.test(
      lowerAll
    )
  ) {
    riskScore += 30;
    reasons.push(
      isAr
        ? "تم رصد رابط أو نطاق خارجي/مختصر — تحقق جيداً قبل فتح الرابط أو إرسال أي أصول."
        : "Detected an external or shortened link/domain — verify carefully before opening or sending assets."
    );
  }

  if (
    /(claim\s*(bonus|reward|pi|airdrop)|seed\s*phrase|passphrase|private\s*key|unlock\s*wallet|verify\s*account|kyc\s*reward|free\s*pi|migration\s*claim)/i.test(
      lowerAll
    )
  ) {
    riskScore += 45;
    reasons.push(
      isAr
        ? "تتضمن البيانات عبارات استدراج أو مطالبة شائعة في محاولات التصيد وسرقة المحافظ."
        : "Includes credential-harvesting or phishing lure wording commonly used to steal wallets."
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
