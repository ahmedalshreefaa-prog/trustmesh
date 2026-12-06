import { NextRequest, NextResponse } from "next/server";
import type { RiskLevel, ThreatScanResult } from "@/types/security";

function isValidHttpUrl(value: string): boolean {
  try {
    const parsed = new URL(value);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

function isStellarOrPiPublicKey(value: string): boolean {
  // عناوين Stellar/Pi العامة تبدأ عادة بحرف G وطولها 56 حرفًا
  return /^G[A-Z2-7]{55}$/.test(value);
}

function evaluateTarget(target: string): Omit<ThreatScanResult, "cached" | "checkedAt"> {
  const trimmed = target.trim();

  if (isStellarOrPiPublicKey(trimmed)) {
    return {
      target: trimmed,
      targetType: "wallet",
      riskLevel: "safe",
      score: 10,
      reasons: [
        "صيغة العنوان مطابقة لعناوين الشبكة العامة (56 حرفًا تبدأ بـ G).",
        "يُنصح دائمًا بمراجعة سجل المعاملات والميمو قبل إرسال أي تحويل.",
      ],
    };
  }

  if (isValidHttpUrl(trimmed)) {
    const parsed = new URL(trimmed);
    const lowerHost = parsed.hostname.toLowerCase();
    const reasons: string[] = [];
    let score = 15;
    let riskLevel: RiskLevel = "safe";

    if (parsed.protocol !== "https:") {
      score += 35;
      reasons.push("الرابط لا يستخدم بروتوكول HTTPS المشفر.");
    }

    const suspiciousKeywords = [
      "free-pi",
      "claim-pi",
      "pi-airdrop",
      "passphrase",
      "wallet-verify",
      "seed-phrase",
      "unlock-pi",
    ];

    if (suspiciousKeywords.some((kw) => lowerHost.includes(kw) || parsed.pathname.toLowerCase().includes(kw))) {
      score += 55;
      reasons.push("يحتوي الرابط أو النطاق على كلمات شائعة في صفحات التصيد الاحتيالي.");
    }

    if (/^\d{1,3}(\.\d{1,3}){3}$/.test(lowerHost)) {
      score += 40;
      reasons.push("الرابط يستخدم عنوان IP مباشر بدل اسم نطاق معروف.");
    }

    if (score >= 65) {
      riskLevel = "malicious";
    } else if (score >= 30) {
      riskLevel = "suspicious";
    } else {
      reasons.push("لم يتم رصد مؤشرات خطر واضحة في الفحص الأولي للرابط.");
    }

    return {
      target: trimmed,
      targetType: "url",
      riskLevel,
      score: Math.min(score, 100),
      reasons,
    };
  }

  return {
    target: trimmed,
    targetType: "url",
    riskLevel: "unknown",
    score: 50,
    reasons: ["المدخل ليس عنوان محفظة بصيغة G... ولا رابط ويب صالح (http/https)."],
  };
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as { target?: string };
    const target = body.target?.trim();

    if (!target) {
      return NextResponse.json(
        { error: "يرجى إدخال رابط أو عنوان محفظة للفحص." },
        { status: 400 }
      );
    }

    const evaluation = evaluateTarget(target);
    const result: ThreatScanResult = {
      ...evaluation,
      cached: false,
      checkedAt: new Date().toISOString(),
    };

    return NextResponse.json(result, { status: 200 });
  } catch {
    return NextResponse.json(
      { error: "تعذر إتمام عملية الفحص حاليًا." },
      { status: 500 }
    );
  }
}
