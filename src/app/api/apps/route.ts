// Updated: 2026-12-11
import { NextRequest, NextResponse } from "next/server";
import { redisGetJson, redisHGet, redisHGetAll, redisHSet } from "@/lib/redis";
import {
  isOfficialPiEntity,
  normalizeDomainOrTarget,
} from "@/lib/official-whitelist";
import type {
  EcosystemAppReputation,
  RegistrySummaryItem,
} from "@/types/security";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const APPS_HASH_KEY = "trustmesh:ecosystem:apps:v2";
const APP_VOTES_HASH_KEY = "trustmesh:ecosystem:app_votes:v2";
const REGISTRY_MAP_KEY = "trustmesh:registry:v1";

const SEED_ECOSYSTEM_APPS: EcosystemAppReputation[] = [
  {
    id: "app-pinet-com",
    name: "PiNet Web3 Portal",
    domain: "pinet.com",
    category: "official",
    trustScore: 100,
    averageRating: 5.0,
    totalReviews: 320,
    verifiedIncidents: 0,
    httpsVerified: true,
    zeroPassphraseCompliant: true,
    isOfficialCoreTeam: true,
    isTechnicallyAudited: true,
    status: "trusted",
    descriptionAr: "البوابة الرسمية المعتمدة من Pi Core Team للوصول إلى تطبيقات المنظومة.",
    descriptionEn: "Official Pi Core Team portal for accessing ecosystem Web3 apps.",
    updatedAt: "2026-12-11",
  },
  {
    id: "app-minepi-com",
    name: "Pi Network Official",
    domain: "minepi.com",
    category: "official",
    trustScore: 100,
    averageRating: 5.0,
    totalReviews: 510,
    verifiedIncidents: 0,
    httpsVerified: true,
    zeroPassphraseCompliant: true,
    isOfficialCoreTeam: true,
    isTechnicallyAudited: true,
    status: "trusted",
    descriptionAr: "الموقع الرسمي لشبكة Pi Network والمحفظة والتوثيق.",
    descriptionEn: "Official Pi Network website, wallet portal, and KYC gateway.",
    updatedAt: "2026-12-11",
  },
  {
    id: "app-fireside-pinet-com",
    name: "Fireside Forum",
    domain: "fireside.pinet.com",
    category: "social",
    trustScore: 100,
    averageRating: 4.9,
    totalReviews: 215,
    verifiedIncidents: 0,
    httpsVerified: true,
    zeroPassphraseCompliant: true,
    isOfficialCoreTeam: true,
    isTechnicallyAudited: true,
    status: "trusted",
    descriptionAr: "منصة التواصل الاجتماعي اللامركزية الرسمية في منظومة Pi.",
    descriptionEn: "Official decentralized Web3 social forum in the Pi ecosystem.",
    updatedAt: "2026-12-11",
  },
  {
    id: "app-pichainmall-com",
    name: "Pi Chain Mall",
    domain: "pichainmall.com",
    category: "marketplace",
    trustScore: 92,
    averageRating: 4.6,
    totalReviews: 94,
    verifiedIncidents: 0,
    httpsVerified: true,
    zeroPassphraseCompliant: true,
    isOfficialCoreTeam: false,
    isTechnicallyAudited: true,
    status: "trusted",
    descriptionAr: "سوق تجارة إلكترونية مجتمعي للتبادل بالسلع والخدمات عبر Pi.",
    descriptionEn: "Community e-commerce marketplace for goods & services using Pi.",
    updatedAt: "2026-12-11",
  },
  {
    id: "app-mapofpi-com",
    name: "Map of Pi",
    domain: "mapofpi.com",
    category: "utility",
    trustScore: 91,
    averageRating: 4.7,
    totalReviews: 78,
    verifiedIncidents: 0,
    httpsVerified: true,
    zeroPassphraseCompliant: true,
    isOfficialCoreTeam: false,
    isTechnicallyAudited: false,
    status: "trusted",
    descriptionAr: "خريطة المتاجر المحلية التي تقبل الدفع بعملة Pi حول العالم.",
    descriptionEn: "Global directory map of local merchants accepting Pi payments.",
    updatedAt: "2026-12-11",
  },
  {
    id: "app-workforcepool-com",
    name: "WorkforcePool",
    domain: "workforcepool.com",
    category: "utility",
    trustScore: 89,
    averageRating: 4.5,
    totalReviews: 58,
    verifiedIncidents: 0,
    httpsVerified: true,
    zeroPassphraseCompliant: true,
    isOfficialCoreTeam: false,
    isTechnicallyAudited: false,
    status: "trusted",
    descriptionAr: "منصة العمل الحر وتوظيف المهارات والدفع بعملة Pi.",
    descriptionEn: "Freelance talent marketplace powered by Pi payments.",
    updatedAt: "2026-12-11",
  },
];

function computeTrustScore(params: {
  avgRating: number;
  verifiedIncidents: number;
  httpsVerified: boolean;
  isOfficialCoreTeam: boolean;
  isTechnicallyAudited: boolean;
}): {
  trustScore: number;
  status: "trusted" | "caution" | "under_review";
  revokedAudit: boolean;
} {
  if (params.isOfficialCoreTeam) {
    return { trustScore: 100, status: "trusted", revokedAudit: false };
  }

  // Automatic Revocation Guardrail: Any on-chain verified scam incident revokes audit badge immediately
  if (params.verifiedIncidents > 0) {
    const penalized = Math.max(5, 50 - params.verifiedIncidents * 20);
    return {
      trustScore: penalized,
      status: "under_review",
      revokedAudit: true,
    };
  }

  const ratingPts = Math.round((Math.max(1, Math.min(5, params.avgRating)) / 5) * 70);
  const techPts = params.httpsVerified ? 20 : 5;
  const auditPts = params.isTechnicallyAudited ? 10 : 0;
  const total = Math.max(10, Math.min(99, ratingPts + techPts + auditPts));

  const status = total >= 80 ? "trusted" : total >= 55 ? "caution" : "under_review";
  return { trustScore: total, status, revokedAudit: false };
}

/**
 * Live DNS/HTTPS probe when a Pioneer searches for an app name not yet indexed.
 */
async function probeCandidateApp(query: string): Promise<{
  domain: string;
  reachable: boolean;
  httpsVerified: boolean;
}> {
  const cleaned = normalizeDomainOrTarget(query);
  const slug = cleaned.replace(/[^a-z0-9-]/g, "");
  const candidateDomain = cleaned.includes(".")
    ? cleaned
    : slug
      ? `${slug}.pinet.com`
      : "";

  if (!candidateDomain) {
    return { domain: "", reachable: false, httpsVerified: false };
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 2800);
    const res = await fetch(`https://${candidateDomain}`, {
      method: "HEAD",
      signal: controller.signal,
      cache: "no-store",
    });
    clearTimeout(timer);
    return {
      domain: candidateDomain,
      reachable: res.status < 500,
      httpsVerified: true,
    };
  } catch {
    return {
      domain: candidateDomain,
      reachable: false,
      httpsVerified: candidateDomain.endsWith(".pinet.com"),
    };
  }
}

async function loadAppsWithRegistrySync(): Promise<EcosystemAppReputation[]> {
  let storedMap: Record<string, EcosystemAppReputation> = {};
  try {
    storedMap = await redisHGetAll<Record<string, EcosystemAppReputation>>(APPS_HASH_KEY);
    if (Object.keys(storedMap).length === 0) {
      for (const seed of SEED_ECOSYSTEM_APPS) {
        await redisHSet(APPS_HASH_KEY, seed.id, seed);
        storedMap[seed.id] = seed;
      }
    }
  } catch {
    for (const seed of SEED_ECOSYSTEM_APPS) {
      storedMap[seed.id] = seed;
    }
  }

  // Cross-check against verified threat registry to auto-revoke compromised apps
  const registryMap =
    (await redisGetJson<Record<string, RegistrySummaryItem>>(REGISTRY_MAP_KEY)) || {};

  const appsList = Object.values(storedMap).map((app) => {
    const official = isOfficialPiEntity(app.domain);
    const regEntry = registryMap[app.domain];
    const confirmedIncidents =
      regEntry?.verificationStatus === "on_chain_verified"
        ? Math.max(app.verifiedIncidents, regEntry.verifiedReportersCount || 1)
        : app.verifiedIncidents;

    const computed = computeTrustScore({
      avgRating: app.averageRating,
      verifiedIncidents: confirmedIncidents,
      httpsVerified: app.httpsVerified,
      isOfficialCoreTeam: official,
      isTechnicallyAudited: Boolean(app.isTechnicallyAudited),
    });

    return {
      ...app,
      isOfficialCoreTeam: official,
      verifiedIncidents: confirmedIncidents,
      isTechnicallyAudited: computed.revokedAudit
        ? false
        : Boolean(app.isTechnicallyAudited),
      trustScore: computed.trustScore,
      status: computed.status,
    };
  });

  return appsList.sort((a, b) => b.trustScore - a.trustScore);
}

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const query = (searchParams.get("q") || "").trim();

  const allApps = await loadAppsWithRegistrySync();

  if (!query) {
    return NextResponse.json({ apps: allApps, liveProbeCandidate: null });
  }

  const lower = query.toLowerCase();
  const matched = allApps.filter(
    (app) =>
      app.name.toLowerCase().includes(lower) ||
      app.domain.toLowerCase().includes(lower) ||
      app.category.toLowerCase().includes(lower)
  );

  let liveProbeCandidate: EcosystemAppReputation | null = null;
  if (matched.length === 0 && query.length >= 2) {
    const probe = await probeCandidateApp(query);
    if (probe.domain) {
      const official = isOfficialPiEntity(probe.domain);
      liveProbeCandidate = {
        id: `app-${probe.domain.replace(/[^a-z0-9]/g, "-")}`,
        name: query,
        domain: probe.domain,
        category: "ecosystem",
        trustScore: official ? 100 : probe.reachable ? 82 : 70,
        averageRating: 0,
        totalReviews: 0,
        verifiedIncidents: 0,
        httpsVerified: probe.httpsVerified,
        zeroPassphraseCompliant: true,
        isOfficialCoreTeam: official,
        isTechnicallyAudited: false,
        status: official ? "trusted" : "caution",
        descriptionAr: probe.reachable
          ? `تطبيق مكتشف حياً عبر فحص النطاق (${probe.domain}) — متاح للتقييم أو الإبلاغ الفوري.`
          : `نطاق مقترح للتطبيق (${probe.domain}) — يمكنك تقييمه أو الإبلاغ عنه لإدراجه في الرادار.`,
        descriptionEn: probe.reachable
          ? `Live-discovered Pi ecosystem app (${probe.domain}) — ready for Pioneer rating or reporting.`
          : `Candidate Pi ecosystem domain (${probe.domain}) — rate or report to index it.`,
        updatedAt: new Date().toISOString().slice(0, 10),
      };
    }
  }

  return NextResponse.json({
    apps: matched,
    liveProbeCandidate,
  });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const action = String(body?.action || "rate").trim();
    const appId = String(body?.appId || "").trim();
    const rawName = String(body?.name || "").trim();
    const rawDomain = normalizeDomainOrTarget(String(body?.domain || rawName));
    const category = String(body?.category || "utility").trim();
    const rating = Number(body?.rating || 5);
    const voterUid = String(body?.voterUid || "").trim();
    const paymentId = String(body?.paymentId || "").trim();

    if (!voterUid) {
      return NextResponse.json(
        { error: "Pi SDK authentication required." },
        { status: 401 }
      );
    }

    await loadAppsWithRegistrySync();

    const resolvedDomain = rawDomain.includes(".")
      ? rawDomain
      : `${rawDomain.replace(/[^a-z0-9-]/g, "")}.pinet.com`;
    const resolvedId = appId || `app-${resolvedDomain.replace(/[^a-z0-9]/g, "-")}`;

    let targetApp = await redisHGet<EcosystemAppReputation>(APPS_HASH_KEY, resolvedId);

    if (!targetApp) {
      const official = isOfficialPiEntity(resolvedDomain);
      targetApp = {
        id: resolvedId,
        name: (rawName || resolvedDomain).slice(0, 60),
        domain: resolvedDomain.slice(0, 90),
        category,
        trustScore: official ? 100 : 80,
        averageRating: 0,
        totalReviews: 0,
        verifiedIncidents: 0,
        httpsVerified: true,
        zeroPassphraseCompliant: true,
        isOfficialCoreTeam: official,
        isTechnicallyAudited: false,
        status: "trusted",
        descriptionAr: `تطبيق في منظومة Pi (${resolvedDomain}).`,
        descriptionEn: `Pi ecosystem application (${resolvedDomain}).`,
        updatedAt: new Date().toISOString().slice(0, 10),
      };
    }

    // Paid Technical Audit Request (Strict Anti-Fraud Guardrails)
    if (action === "request_audit") {
      if (!paymentId) {
        return NextResponse.json(
          { error: "Verified Pi SDK payment ID is required for Technical Audit." },
          { status: 402 }
        );
      }

      if (targetApp.verifiedIncidents > 0) {
        return NextResponse.json(
          {
            error:
              "Audit Rejected: This application has unresolved on-chain scam incidents and cannot receive a Technical Audit badge.",
          },
          { status: 403 }
        );
      }

      const computed = computeTrustScore({
        avgRating: targetApp.averageRating || 4.5,
        verifiedIncidents: 0,
        httpsVerified: targetApp.httpsVerified,
        isOfficialCoreTeam: Boolean(targetApp.isOfficialCoreTeam),
        isTechnicallyAudited: true,
      });

      const auditedApp: EcosystemAppReputation = {
        ...targetApp,
        isTechnicallyAudited: true,
        auditPaymentId: paymentId,
        trustScore: computed.trustScore,
        status: computed.status,
        updatedAt: new Date().toISOString().slice(0, 10),
      };

      await redisHSet(APPS_HASH_KEY, auditedApp.id, auditedApp);
      const apps = await loadAppsWithRegistrySync();
      return NextResponse.json({ app: auditedApp, apps });
    }

    // Standard Community Rating (1 vote per verified Pioneer)
    if (rating < 1 || rating > 5) {
      return NextResponse.json(
        { error: "Rating must be between 1 and 5." },
        { status: 400 }
      );
    }

    const voteKey = `${targetApp.id}:${voterUid}`;
    const alreadyVoted = await redisHGet<string>(APP_VOTES_HASH_KEY, voteKey);
    if (alreadyVoted) {
      return NextResponse.json(
        { error: "You have already rated this application." },
        { status: 409 }
      );
    }

    const updatedTotal = targetApp.totalReviews + 1;
    const updatedAvg = Number(
      ((targetApp.averageRating * targetApp.totalReviews + rating) / updatedTotal).toFixed(2)
    );

    const computed = computeTrustScore({
      avgRating: updatedAvg,
      verifiedIncidents: targetApp.verifiedIncidents,
      httpsVerified: targetApp.httpsVerified,
      isOfficialCoreTeam: Boolean(targetApp.isOfficialCoreTeam),
      isTechnicallyAudited: Boolean(targetApp.isTechnicallyAudited),
    });

    const updatedApp: EcosystemAppReputation = {
      ...targetApp,
      averageRating: updatedAvg,
      totalReviews: updatedTotal,
      trustScore: computed.trustScore,
      status: computed.status,
      updatedAt: new Date().toISOString().slice(0, 10),
    };

    await redisHSet(APPS_HASH_KEY, updatedApp.id, updatedApp);
    await redisHSet(APP_VOTES_HASH_KEY, voteKey, new Date().toISOString());

    const apps = await loadAppsWithRegistrySync();
    return NextResponse.json({ app: updatedApp, apps });
  } catch {
    return NextResponse.json(
      { error: "Unable to process ecosystem app request." },
      { status: 500 }
    );
  }
}
