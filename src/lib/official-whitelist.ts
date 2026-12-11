// Updated: 2026-12-11

// Exact official domains owned and operated exclusively by Pi Core Team
export const OFFICIAL_EXACT_DOMAINS = new Set<string>([
  "minepi.com",
  "pi.app",
  "pinet.com",
  "socialchain.app",
  "kyc.pi",
  "wallet.pi",
  "brainstorm.pi",
  "fireside.pinet.com",
  "chat.pinet.com",
  "ecosystem.pinet.com",
  "blockexplorer.minepi.com",
  "developers.minepi.com",
]);

// Parent domains where ALL subdomains belong exclusively to Pi Core Team
export const OFFICIAL_STRICT_ROOTS: readonly string[] = [
  "minepi.com",
  "socialchain.app",
];

export const OFFICIAL_PI_WALLETS = new Set<string>([
  // Verified Pi Core Team & System Protocol public addresses
]);

export function normalizeDomainOrTarget(raw: string): string {
  const trimmed = raw.trim();
  if (/^G[A-Z2-7]{55}$/.test(trimmed) || /^M[A-Z2-7]{68}$/.test(trimmed)) {
    return trimmed;
  }
  return trimmed
    .replace(/^https?:\/\//i, "")
    .replace(/^www\./i, "")
    .split("/")[0]
    .split("?")[0]
    .trim()
    .toLowerCase();
}

export function isOfficialPiEntity(rawTarget: string): boolean {
  const normalized = normalizeDomainOrTarget(rawTarget);
  if (!normalized) return false;
  if (OFFICIAL_PI_WALLETS.has(normalized)) return true;

  if (OFFICIAL_EXACT_DOMAINS.has(normalized)) {
    return true;
  }

  return OFFICIAL_STRICT_ROOTS.some(
    (root) => normalized === root || normalized.endsWith(`.${root}`)
  );
}
