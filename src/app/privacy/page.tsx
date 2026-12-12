import Link from "next/link";

export default function PrivacyPolicy() {
  return (
    <div style={{ minHeight: "100vh", background: "#FFFFFF", color: "#1E293B", padding: "40px 20px", fontFamily: "system-ui, -apple-system, sans-serif" }}>
      <div style={{ maxWidth: "760px", margin: "0 auto" }}>
        
        <div style={{ marginBottom: "40px", borderBottom: "1px solid #E2E8F0", paddingBottom: "20px" }}>
          <Link href="/" style={{ display: "inline-flex", alignItems: "center", gap: "8px", color: "#0066FF", textDecoration: "none", fontWeight: 600, marginBottom: "20px" }}>
            ← Back to App
          </Link>
          <h1 style={{ fontSize: "36px", fontWeight: 800, letterSpacing: "-0.03em", margin: 0 }}>Privacy Policy</h1>
          <p style={{ color: "#64748B", marginTop: "10px" }}>Last Updated: December 12, 2026</p>
        </div>

        <div style={{ display: "grid", gap: "30px", lineHeight: 1.8, fontSize: "16px", color: "#334155" }}>
          <section>
            <h2 style={{ fontSize: "22px", fontWeight: 700, color: "#0F172A", marginBottom: "12px" }}>1. Introduction</h2>
            <p>TrustMesh ("we", "our", or "us") is committed to protecting your privacy. This Privacy Policy explains how we handle your information when you use our application within the Pi Browser ecosystem.</p>
          </section>

          <section>
            <h2 style={{ fontSize: "22px", fontWeight: 700, color: "#0F172A", marginBottom: "12px" }}>2. Information We Collect</h2>
            <p>We do not collect personal identifying information (PII) such as your email, phone number, or real name. When you authenticate using the Pi SDK, we only receive your Pi Network Username and User ID (UID) to facilitate core features like community reporting and reputation tracking.</p>
          </section>

          <section>
            <h2 style={{ fontSize: "22px", fontWeight: 700, color: "#0F172A", marginBottom: "12px" }}>3. How We Use Information</h2>
            <p>The limited data we receive is used strictly to:</p>
            <ul style={{ paddingInlineStart: "20px", marginTop: "10px", display: "grid", gap: "8px" }}>
              <li>Authenticate you securely within the app.</li>
              <li>Prevent spam and abuse in our community reporting system.</li>
              <li>Display your public alias on the dashboard.</li>
            </ul>
          </section>

          <section>
            <h2 style={{ fontSize: "22px", fontWeight: 700, color: "#0F172A", marginBottom: "12px" }}>4. Data Security</h2>
            <p>We employ industry-standard security measures, including Rate Limiting and JWT token verification. <strong>We never ask for your Pi Network Passphrase</strong>, and you should never enter it outside the official Pi Wallet.</p>
          </section>
        </div>
      </div>
    </div>
  );
}
