import Link from "next/link";

export default function TermsOfService() {
  return (
    <div style={{ minHeight: "100vh", background: "#FFFFFF", color: "#1E293B", padding: "40px 20px", fontFamily: "system-ui, -apple-system, sans-serif" }}>
      <div style={{ maxWidth: "760px", margin: "0 auto" }}>
        
        <div style={{ marginBottom: "40px", borderBottom: "1px solid #E2E8F0", paddingBottom: "20px" }}>
          <Link href="/" style={{ display: "inline-flex", alignItems: "center", gap: "8px", color: "#0066FF", textDecoration: "none", fontWeight: 600, marginBottom: "20px" }}>
            ← Back to App
          </Link>
          <h1 style={{ fontSize: "36px", fontWeight: 800, letterSpacing: "-0.03em", margin: 0 }}>Terms of Service</h1>
          <p style={{ color: "#64748B", marginTop: "10px" }}>Last Updated: December 12, 2026</p>
        </div>

        <div style={{ display: "grid", gap: "30px", lineHeight: 1.8, fontSize: "16px", color: "#334155" }}>
          <section>
            <h2 style={{ fontSize: "22px", fontWeight: 700, color: "#0F172A", marginBottom: "12px" }}>1. Acceptance of Terms</h2>
            <p>By accessing and using TrustMesh, you agree to be bound by these Terms of Service and all applicable Pi Network ecosystem guidelines.</p>
          </section>

          <section>
            <h2 style={{ fontSize: "22px", fontWeight: 700, color: "#0F172A", marginBottom: "12px" }}>2. Description of Service</h2>
            <p>TrustMesh is a community-driven security tool. We provide tools to scan Pi wallet addresses for potential risks. The results provided are for informational purposes and should not be considered absolute financial advice.</p>
          </section>

          <section>
            <h2 style={{ fontSize: "22px", fontWeight: 700, color: "#0F172A", marginBottom: "12px" }}>3. User Responsibilities</h2>
            <p>You agree to never submit false, malicious, or defamatory reports against legitimate applications or individuals. Abuse of our API endpoints is strictly prohibited and will result in account restriction.</p>
          </section>

          <section>
            <h2 style={{ fontSize: "22px", fontWeight: 700, color: "#0F172A", marginBottom: "12px" }}>4. Limitation of Liability</h2>
            <p>TrustMesh is provided "as is". We do not guarantee that the scanner will detect 100% of scams. We shall not be held liable for any financial losses resulting from your interaction with third-party applications in the Pi Ecosystem.</p>
          </section>
        </div>
      </div>
    </div>
  );
}
