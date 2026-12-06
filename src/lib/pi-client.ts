import type { PiAuthenticatedUser } from "@/types/security";

export interface PiAuthResult {
  accessToken: string;
  user: PiAuthenticatedUser;
}

declare global {
  interface Window {
    Pi?: {
      init: (config: { version: string; sandbox?: boolean }) => void;
      authenticate: (
        scopes: string[],
        onIncompletePaymentFound: (payment: unknown) => void
      ) => Promise<PiAuthResult>;
    };
  }
}

export function initPiSdk(sandbox = false): void {
  if (typeof window === "undefined" || !window.Pi) return;
  window.Pi.init({ version: "2.0", sandbox });
}

export async function authenticateWithPi(): Promise<PiAuthResult> {
  if (typeof window === "undefined" || !window.Pi) {
    throw new Error("يجب فتح TrustMesh داخل Pi Browser للمصادقة.");
  }

  // لا يتم توجيه المستخدم خارج Pi Browser ولا يُطلب أي Passphrase أبدًا
  return window.Pi.authenticate(["username"], (_incompletePayment) => {
    // معالجة المدفوعات غير المكتملة إن وُجدت مستقبلًا دون تعطيل المصادقة
  });
}
