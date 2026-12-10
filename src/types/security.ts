// Updated: 2026-12-10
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
