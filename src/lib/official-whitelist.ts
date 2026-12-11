// Updated: 2026-12-11

export const OFFICIAL_PI_DOMAINS: readonly string[] = [
  "minepi.com",
  "pi.app",
  "pinet.com",
  "socialchain.app",
  "blockexplorer.minepi.com",
  "developers.minepi.com",
  "kyc.pi",
  "wallet.pi",
  "brainstorm.pi",
  "fireside.pinet.com",
  "chat.pinet.com",
  "ecosystem.pinet.com",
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

  return OFFICIAL_PI_DOMAINS.some(
    (official) =>
      normalized === official || normalized.endsWith(`.${official}`)
  );
}
