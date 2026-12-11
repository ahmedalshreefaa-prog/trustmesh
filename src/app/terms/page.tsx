import Link from "next/link";

export default function TermsOfService() {
  return (
    <div style={{ maxWidth: "800px", margin: "0 auto", padding: "40px 20px", color: "#1e293b", fontFamily: "system-ui, sans-serif", direction: "ltr" }}>
      <h1 style={{ fontSize: "28px", fontWeight: "bold", marginBottom: "10px" }}>Terms of Service</h1>
      <p style={{ fontSize: "14px", color: "#64748b", marginBottom: "30px" }}>Last updated: December 11, 2026</p>

      <section style={{ marginBottom: "25px" }}>
        <h2 style={{ fontSize: "20px", fontWeight: "bold", marginBottom: "10px" }}>1. Acceptance of Terms</h2>
        <p style={{ lineHeight: "1.6" }}>By accessing and using TrustMesh, you agree to be bound by these Terms of Service and all applicable Pi Network ecosystem guidelines. If you do not agree, please discontinue use of the application.</p>
      </section>

      <section style={{ marginBottom: "25px" }}>
        <h2 style={{ fontSize: "20px", fontWeight: "bold", marginBottom: "10px" }}>2. Description of Service</h2>
        <p style={{ lineHeight: "1.6" }}>TrustMesh is a community-driven security and reputation tool. We provide tools to scan Pi wallet addresses and domains for potential phishing risks, and maintain a community registry of reported scams. The results provided are for informational purposes and should not be considered absolute financial or security advice.</p>
      </section>

      <section style={{ marginBottom: "25px" }}>
        <h2 style={{ fontSize: "20px", fontWeight: "bold", marginBottom: "10px" }}>3. User Responsibilities</h2>
        <p style={{ lineHeight: "1.6" }}>You agree to:
          <br />- Never submit false, malicious, or defamatory reports against legitimate applications or individuals.
          <br />- Not attempt to reverse-engineer, exploit, or abuse the API endpoints of this application.
          <br />- Understand that submitting on-chain data (like transactions) is immutable and public.</p>
      </section>

      <section style={{ marginBottom: "25px" }}>
        <h2 style={{ fontSize: "20px", fontWeight: "bold", marginBottom: "10px" }}>4. Limitation of Liability</h2>
        <p style={{ lineHeight: "1.6" }}>TrustMesh is provided "as is". We do not guarantee that the scanner will detect 100% of scams. We shall not be held liable for any financial losses, stolen passphrases, or damages resulting from your interaction with third-party applications in the Pi Ecosystem.</p>
      </section>

      <section style={{ marginBottom: "25px" }}>
        <h2 style={{ fontSize: "20px", fontWeight: "bold", marginBottom: "10px" }}>5. Modifications</h2>
        <p style={{ lineHeight: "1.6" }}>We reserve the right to update these terms at any time. Continued use of the application after changes constitutes acceptance of the new terms.</p>
      </section>

      <div style={{ marginTop: "40px", paddingTop: "20px", borderTop: "1px solid #e2e8f0" }}>
        <Link href="/" style={{ color: "#2563eb", textDecoration: "underline" }}>← Back to Home</Link>
      </div>
    </div>
  );
}
