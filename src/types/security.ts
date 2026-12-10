// Updated: 2026-12-10
export type LanguageCode = "ar" | "en" | string;

export type RiskLevel = "low" | "medium" | "high" | "critical" | string;

export type CredibilityTier =
  | "unverified"
  | "new"
  | "trusted"
  | "verified"
  | "guardian"
  | string;

export type VerificationStatus =
  | "pending"
  | "verified"
  | "disputed"
  | "rejected"
  | "confirmed"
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
  [key: string]: unknown;
}

export interface PublicReportItem {
  id: string;
  target: string;
  category?: string;
  riskLevel?: RiskLevel;
  verificationStatus?: VerificationStatus;
  description?: string;
  evidence?: string;
  reporterAlias?: string;
  reporterHash?: string;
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
  lastReportedAt?: string;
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

export interface TheftEvidenceReport {
  id?: string;
  targetWallet?: string;
  targetDomain?: string;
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
  [key: string]: unknown;
}

export interface ScanResultPayload {
  target: string;
  riskLevel: RiskLevel;
  riskScore?: number;
  verdictAr?: string;
  verdictEn?: string;
  reasonsAr?: string[];
  reasonsEn?: string[];
  checkedAt?: string;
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
