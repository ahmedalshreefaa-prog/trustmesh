// Updated: 2026-12-11
import { NextRequest, NextResponse } from "next/server";
import { redisHGet, redisHGetAll, redisHSet } from "@/lib/redis";
import type { EcosystemAppReputation } from "@/types/security";

const APPS_HASH_KEY = "trustmesh:ecosystem:apps";
const APP_VOTES_HASH_KEY = "trustmesh:ecosystem:app_votes";

const SEED_APPS: EcosystemAppReputation[] = [
  {
    id: "app-pinet-browser",
    name: "PiNet & Pi Browser Portal",
    domain: "pinet.com",
    category: "utility",
    trustScore: 98,
    averageRating: 4.9,
    totalReviews: 142,
    verifiedIncidents: 0,
    httpsVerified: true,
    zeroPassphraseCompliant: true,
    status: "trusted",
    descriptionAr: "بوابة الوصول الرسمية لتطبيقات Web3 داخل منظومة شبكة Pi.",
    descriptionEn: "Official Pi Network Web3 application access portal.",
    updatedAt: "2026-12-11",
  },
  {
    id: "app-pi-chain-mall",
    name: "Pi Chain Mall",
    domain: "pichainmall.com",
    category: "marketplace",
    trustScore: 91,
    averageRating: 4.6,
    totalReviews: 89,
    verifiedIncidents: 0,
    httpsVerified: true,
    zeroPassphraseCompliant: true,
    status: "trusted",
    descriptionAr: "سوق تجارة إلكترونية مجتمعي للتبادل بالسلع والخدمات عبر Pi.",
    descriptionEn: "Community e-commerce marketplace for goods & services using Pi.",
    updatedAt: "2026-12-11",
  },
  {
    id: "app-workforce-pool",
    name: "WorkforcePool",
    domain: "workforcepool.com",
    category: "utility",
    trustScore: 89,
    averageRating: 4.5,
    totalReviews: 54,
    verifiedIncidents: 0,
    httpsVerified: true,
    zeroPassphraseCompliant: true,
    status: "trusted",
    descriptionAr: "منصة للعمل الحر وتوظيف المهارات والدفع بعملة Pi.",
    descriptionEn: "Freelance talent marketplace powered by Pi payments.",
    updatedAt: "2026-12-11",
  },
];

function computeCompositeTrustScore(
  avgRating: number,
  verifiedIncidents: number,
  httpsVerified: boolean
): { trustScore: number; status: "trusted" | "caution" | "under_review" } {
  const ratingComponent = Math.round((Math.max(1, Math.min(5, avgRating)) / 5) * 75);
  const techComponent = httpsVerified ? 25 : 10;
  const incidentPenalty = verifiedIncidents * 18;
  const rawScore = Math.max(5, Math.min(100, ratingComponent + techComponent - incidentPenalty));

  const status =
    rawScore >= 80 ? "trusted" : rawScore >= 55 ? "caution" : "under_review";
  return { trustScore: rawScore, status };
}

async function loadAllApps(): Promise<EcosystemAppReputation[]> {
  try {
    const stored = await redisHGetAll<Record<string, EcosystemAppReputation>>(APPS_HASH_KEY);
    const list = Object.values(stored || {});
    if (list.length > 0) {
      return list.sort((a, b) => b.trustScore - a.trustScore);
    }
    for (const app of SEED_APPS) {
      await redisHSet(APPS_HASH_KEY, app.id, app);
    }
    return SEED_APPS;
  } catch {
    return SEED_APPS;
  }
}

export async function GET() {
  const apps = await loadAllApps();
  return NextResponse.json({ apps });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const appId = String(body?.appId || "").trim();
    const newAppName = String(body?.name || "").trim();
    const newAppDomain = String(body?.domain || "")
      .trim()
      .toLowerCase()
      .replace(/^https?:\/\//, "")
      .replace(/\/.*$/, "");
    const category = String(body?.category || "utility").trim();
    const rating = Number(body?.rating || 0);
    const hasVerifiedIncident = Boolean(body?.reportIncident && body?.txHash);
    const voterUid = String(body?.voterUid || "").trim();

    if (!voterUid) {
      return NextResponse.json(
        { error: "Pi SDK authentication required to rate or submit an app." },
        { status: 401 }
      );
    }

    if (rating < 1 || rating > 5) {
      return NextResponse.json(
        { error: "Rating must be between 1 and 5." },
        { status: 400 }
      );
    }

    await loadAllApps();

    let targetApp: EcosystemAppReputation | null = null;

    if (appId) {
      targetApp = await redisHGet<EcosystemAppReputation>(APPS_HASH_KEY, appId);
    }

    if (!targetApp && newAppName && newAppDomain) {
      const slug = `app-${newAppDomain.replace(/[^a-z0-9]/g, "-")}`;
      const existingBySlug = await redisHGet<EcosystemAppReputation>(APPS_HASH_KEY, slug);
      if (existingBySlug) {
        targetApp = existingBySlug;
      } else {
        targetApp = {
          id: slug,
          name: newAppName.slice(0, 60),
          domain: newAppDomain.slice(0, 90),
          category,
          trustScore: 80,
          averageRating: rating,
          totalReviews: 0,
          verifiedIncidents: 0,
          httpsVerified: true,
          zeroPassphraseCompliant: true,
          status: "trusted",
          descriptionAr: `تطبيق مجتمعي مسجل للفحص والتقييم (${newAppDomain}).`,
          descriptionEn: `Community-listed Pi ecosystem app (${newAppDomain}).`,
          updatedAt: new Date().toISOString().slice(0, 10),
        };
      }
    }

    if (!targetApp) {
      return NextResponse.json(
        { error: "Select an existing app or provide a valid name and domain." },
        { status: 400 }
      );
    }

    const voteKey = `${targetApp.id}:${voterUid}`;
    const alreadyVoted = await redisHGet<string>(APP_VOTES_HASH_KEY, voteKey);
    if (alreadyVoted) {
      return NextResponse.json(
        { error: "You have already submitted a rating for this application." },
        { status: 409 }
      );
    }

    const updatedTotal = targetApp.totalReviews + 1;
    const updatedAvg = Number(
      ((targetApp.averageRating * targetApp.totalReviews + rating) / updatedTotal).toFixed(2)
    );
    const updatedIncidents =
      targetApp.verifiedIncidents + (hasVerifiedIncident ? 1 : 0);

    const { trustScore, status } = computeCompositeTrustScore(
      updatedAvg,
      updatedIncidents,
      targetApp.httpsVerified
    );

    const updatedApp: EcosystemAppReputation = {
      ...targetApp,
      averageRating: updatedAvg,
      totalReviews: updatedTotal,
      verifiedIncidents: updatedIncidents,
      trustScore,
      status,
      updatedAt: new Date().toISOString().slice(0, 10),
    };

    await redisHSet(APPS_HASH_KEY, updatedApp.id, updatedApp);
    await redisHSet(APP_VOTES_HASH_KEY, voteKey, new Date().toISOString());

    const apps = await loadAllApps();
    return NextResponse.json({ app: updatedApp, apps });
  } catch {
    return NextResponse.json(
      { error: "Unable to process application reputation update." },
      { status: 500 }
    );
  }
}
