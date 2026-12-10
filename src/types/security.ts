// Updated: 2026-12-10
export type LanguageCode = "ar" | "en" | string;

export type RiskLevel = "low" | "medium" | "high" | "critical" | "safe" | string;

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
  reportersCount: number;
  verifiedReportersCount: number;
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
