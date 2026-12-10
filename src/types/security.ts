// Updated: 2026-12-10
export type RiskLevel = "safe" | "suspicious" | "malicious";

export type VerificationStatus =
  | "on_chain_verified"
  | "community_verified"
  | "pending_review"
  | "disputed";

export type CredibilityTier =
  | "verified_sentinel" // 90 - 100
  | "trusted_guardian"  // 70 - 89
  | "new_pioneer"       // 40 - 69
  | "low_credibility";  // 0 - 39 (flagged / restricted)

export interface PiAuthenticatedUser {
  uid: string;
  username: string;
  accessToken: string;
  verifiedAt?: string;
}

export interface MemoFinding {
  txHash: string;
  createdAt: string;
  amount: string;
  from: string;
  to: string;
  memoText: string;
  category: "phishing_link" | "impersonation" | "dusting_spam" | "benign";
  explanationAr: string;
  explanationEn: string;
}

export interface ThreatScanResult {
  target: string;
  targetType: "wallet" | "url" | "memo" | "unknown";
  riskLevel: RiskLevel;
  score: number; // Threat score 0 - 100 (higher = more dangerous)
  safetyScore: number; // Safety score 0 - 100 (higher = safer)
  isOfficialWhitelisted?: boolean;
  reasons: string[];
  scoreBreakdown?: {
    onChainWeight: number;
    communityWeight: number;
    accountAgeWeight: number;
  };
  memoFindings?: MemoFinding[];
  chain?: {
    isValidWallet: boolean;
    isMuxedWallet?: boolean;
    existsOnChain: boolean;
    horizonReachable: boolean;
    rpcReachable: boolean;
    horizonEndpointUsed: string | null;
    rpcEndpointUsed: string | null;
    lastModifiedLedger?: number;
    homeDomain?: string;
    suspiciousMemosCount: number;
    benignMemosCount: number;
    recentTxCount: number;
  } | null;
}

export interface MemoAlertItem {
  id: string;
  txHash: string;
  createdAt: string;
  from: string;
  to: string;
  amount: string;
  memo: string;
  riskLevel: RiskLevel;
  category: "phishing_link" | "impersonation" | "dusting_spam" | "benign";
  reason: string;
}

export interface PublicReportItem {
  reportId: string;
  targetType: "wallet" | "url";
  suspectWalletOrUrl: string;
  incidentDate: string;
  txHash?: string;
  summary: string;
  evidenceImage?: string; // Compressed WebP/JPEG Data URL (< 100KB)
  reporterAlias: string; // Privacy-safe anonymized handle e.g. "رائد موثّق #4594"
  reporterCredibilityScore: number;
  reporterTier: CredibilityTier;
  verificationStatus: VerificationStatus;
  verifiedIdentity: boolean;
  isOwnReport?: boolean;
  createdAt: string;
}

export interface RegistrySummaryItem {
  target: string;
  targetType: "wallet" | "url";
  reportersCount: number;
  verifiedReportersCount: number;
  safetyScore: number;
  verificationStatus: VerificationStatus;
  reason: string;
  lastUpdated: string;
}

export interface ReporterProfileSummary {
  alias: string;
  credibilityScore: number;
  tier: CredibilityTier;
  totalReports: number;
  verifiedReports: number;
  rejectedOrDisputedReports: number;
  dailyLimit: number;
  reportsToday: number;
  isRestricted: boolean;
}
