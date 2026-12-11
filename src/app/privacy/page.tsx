import Link from "next/link";

export default function PrivacyPolicy() {
  return (
    <div style={{ maxWidth: "800px", margin: "0 auto", padding: "40px 20px", color: "#1e293b", fontFamily: "system-ui, sans-serif", direction: "ltr" }}>
      <h1 style={{ fontSize: "28px", fontWeight: "bold", marginBottom: "10px" }}>Privacy Policy</h1>
      <p style={{ fontSize: "14px", color: "#64748b", marginBottom: "30px" }}>Last updated: December 11, 2026</p>

      <section style={{ marginBottom: "25px" }}>
        <h2 style={{ fontSize: "20px", fontWeight: "bold", marginBottom: "10px" }}>1. Introduction</h2>
        <p style={{ lineHeight: "1.6" }}>TrustMesh ("we", "our", or "us") is committed to protecting your privacy. This Privacy Policy explains how we collect, use, and safeguard your information when you use our application within the Pi Browser ecosystem.</p>
      </section>

      <section style={{ marginBottom: "25px" }}>
        <h2 style={{ fontSize: "20px", fontWeight: "bold", marginBottom: "10px" }}>2. Information We Collect</h2>
        <p style={{ lineHeight: "1.6" }}>We do not collect any personal identifying information (PII) such as your email address, phone number, or real name. When you authenticate using the Pi SDK, we only receive your Pi Network Username and User ID (UID) to provide core features like submitting community reports and tracking reputation.</p>
      </section>

      <section style={{ marginBottom: "25px" }}>
        <h2 style={{ fontSize: "20px", fontWeight: "bold", marginBottom: "10px" }}>3. How We Use Your Information</h2>
        <p style={{ lineHeight: "1.6" }}>The limited information we receive is used solely to:
          <br />- Authenticate you securely within the app.
          <br />- Prevent spam and abuse in our community reporting system.
          <br />- Display your public alias and credibility score on the dashboard.</p>
      </section>

      <section style={{ marginBottom: "25px" }}>
        <h2 style={{ fontSize: "20px", fontWeight: "bold", marginBottom: "10px" }}>4. Data Security</h2>
        <p style={{ lineHeight: "1.6" }}>We use industry-standard security measures, including Rate Limiting and JWT token verification, to protect our application from unauthorized access. We never ask for your Pi Network Passphrase, and you should never enter it outside the official Pi Wallet.</p>
      </section>

      <section style={{ marginBottom: "25px" }}>
        <h2 style={{ fontSize: "20px", fontWeight: "bold", marginBottom: "10px" }}>5. Contact</h2>
        <p style={{ lineHeight: "1.6" }}>If you have any questions about this Privacy Policy, please contact the developer via the Pi Network ecosystem communication channels.</p>
      </section>

      <div style={{ marginTop: "40px", paddingTop: "20px", borderTop: "1px solid #e2e8f0" }}>
        <Link href="/" style={{ color: "#2563eb", textDecoration: "underline" }}>← Back to Home</Link>
      </div>
    </div>
  );
}
