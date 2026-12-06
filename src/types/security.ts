export interface PiAuthenticatedUser {
  uid: string;
  username: string;
}

export interface VerifyAuthResponse {
  authenticated: boolean;
  user?: PiAuthenticatedUser;
  error?: string;
}

export type RiskLevel = "safe" | "suspicious" | "malicious" | "unknown";

export interface ThreatScanResult {
  target: string;
  targetType: "url" | "wallet";
  riskLevel: RiskLevel;
  score: number; // من 0 إلى 100
  reasons: string[];
  cached: boolean;
  checkedAt: string;
}

export interface MemoAlertItem {
  txId: string;
  createdAt: string;
  fromAccount: string;
  amount: string;
  assetType: string;
  memo: string | null;
  suspiciousReason: string | null;
}

export interface TheftEvidenceReport {
  reportId: string;
  reporterUsername: string;
  reporterUid: string;
  incidentDate: string;
  suspectWalletOrUrl: string;
  txHash?: string;
  summary: string;
  createdAt: string;
}
