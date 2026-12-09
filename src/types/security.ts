export type RiskLevel = "safe" | "suspicious" | "malicious" | "unknown";

export interface PiAuthenticatedUser {
  uid: string;
  username: string;
  accessToken?: string;
  verifiedAt?: string;
}

export interface ThreatScanResult {
  target: string;
  targetType: "wallet" | "url" | "memo";
  riskLevel: RiskLevel;
  score: number;
  safetyScore?: number;
  reportersMatched?: number;
  reasons: string[];
  checkedAt: string;
  verifiedAt?: string;
}

export interface MemoAlertItem {
  txId: string;
  createdAt: string;
  fromAccount: string;
  amount: string;
  assetType: "native" | "custom";
  memo: string;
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
