// Updated: 2026-12-11
export type LanguageCode = "ar" | "en" | "es" | "vi" | string;

export type RiskLevel = "low" | "medium" | "high" | "critical" | "safe" | "malicious" | "suspicious" | string;

export type CredibilityTier =
  | "unverified"
  | "new"
  | "trusted"
  | "verified"
  | "guardian"
  | "verified_sentinel"
  | "trusted_guardian"
  | "low_credibility"
  | string;

export type VerificationStatus =
  | "pending"
  | "pending_review"
  | "verified"
  | "community_verified"
  | "disputed"
  | "rejected"
  | "confirmed"
  | "on_chain_verified"
  | string;

export interface PiAuthenticatedUser {
  uid: string;
  username: string;
  accessToken?: string;
}

export interface ReporterProfileSummary {
  alias: string;
  credibilityScore: number;
  tier?: CredibilityTier;
  totalReports?: number;
  confirmedReports?: number;
  dailyRemaining?: number;
  reportsToday?: number;
  dailyLimit?: number;
  [key: string]: unknown;
}

export interface PublicReportItem {
  id: string;
  reportId?: string;
  target: string;
  suspectWalletOrUrl?: string;
  category?: string;
  riskLevel?: RiskLevel;
  verificationStatus?: VerificationStatus;
  description?: string;
  summary?: string;
  evidence?: string;
  evidenceImage?: string;
  incidentDate?: string;
  reporterAlias?: string;
  reporterHash?: string;
  reporterTier?: CredibilityTier;
  reporterCredibilityScore?: number;
  isOwnReport?: boolean;
  createdAt: string;
  upvotes?: number;
  disputes?: number;
  [key: string]: unknown;
}

export interface RegistrySummaryItem {
  target: string;
  category?: string;
  riskLevel?: RiskLevel;
  verificationStatus?: VerificationStatus;
  reportsCount?: number;
  reportersCount: number;
  verifiedReportersCount: number;
  lastReportedAt?: string;
  [key: string]: unknown;
}

export interface EcosystemAppReputation {
  id: string;
  name: string;
  domain: string;
  category: "marketplace" | "defi" | "utility" | "social" | "gaming" | string;
  trustScore: number;
  averageRating: number;
  totalReviews: number;
  verifiedIncidents: number;
  httpsVerified: boolean;
  zeroPassphraseCompliant: boolean;
  status: "trusted" | "caution" | "under_review" | string;
  descriptionAr: string;
  descriptionEn: string;
  updatedAt: string;
  [key: string]: unknown;
}

export interface MemoAlertItem {
  id?: string;
  txId?: string;
  txHash?: string;
  createdAt?: string;
  from?: string;
  fromAccount?: string;
  to?: string;
  amount?: string;
  memoText?: string;
  memo?: string;
  risk?: "high" | "medium" | "low";
  reasonAr?: string;
  reasonEn?: string;
  suspiciousReason?: string;
  [key: string]: unknown;
}

export interface MemoFinding {
  id?: string;
  memo?: string;
  memoText?: string;
  pattern?: string;
  severity?: RiskLevel;
  risk?: "high" | "medium" | "low" | string;
  reasonAr?: string;
  reasonEn?: string;
  description?: string;
  [key: string]: unknown;
}

export interface TheftEvidenceReport {
  id?: string;
  reportId?: string;
  targetWallet?: string;
  targetDomain?: string;
  suspectWalletOrUrl?: string;
  txHash?: string;
  amountLost?: string | number;
  currency?: string;
  incidentDate?: string;
  summary?: string;
  notes?: string;
  evidenceUrl?: string;
  reporterUid?: string;
  reporterUsername?: string;
  createdAt?: string;
  [key: string]: unknown;
}

export interface ScanRequestPayload {
  query?: string;
  target?: string;
  wallet?: string;
  domain?: string;
  memo?: string;
  [key: string]: unknown;
}

export interface ScanResultPayload {
  target: string;
  riskLevel: RiskLevel;
  score?: number;
  riskScore?: number;
  safetyScore?: number;
  verdictAr?: string;
  verdictEn?: string;
  reasons?: string[];
  reasonsAr?: string[];
  reasonsEn?: string[];
  checkedAt?: string;
  [key: string]: unknown;
}

export interface ThreatScanResult {
  target: string;
  normalizedTarget?: string;
  targetType?: "wallet" | "domain" | "memo" | "unknown" | string;
  riskLevel: RiskLevel;
  score?: number;
  riskScore?: number;
  safetyScore?: number;
  status?: VerificationStatus;
  verdictAr?: string;
  verdictEn?: string;
  reasons?: string[];
  reasonsAr?: string[];
  reasonsEn?: string[];
  findings?: MemoFinding[];
  memoFindings?: MemoFinding[];
  reportsCount?: number;
  checkedAt?: string;
  chain?: Record<string, unknown> | null;
  [key: string]: unknown;
}

export interface ThreatReportRecord {
  id: string;
  target: string;
  category?: string;
  riskLevel?: RiskLevel;
  description?: string;
  evidence?: string;
  reporterHash?: string;
  createdAt: string;
  status?: string;
  upvotes?: number;
  disputes?: number;
  [key: string]: unknown;
}
