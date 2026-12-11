import Link from "next/link";

export default function TermsOfService() {
  return (
    <div style={{ minHeight: "100vh", background: "#0B0F19", color: "#F8FAFC", padding: "40px 20px", fontFamily: "system-ui, -apple-system, sans-serif" }}>
      <div style={{ maxWidth: "800px", margin: "0 auto", background: "rgba(19, 25, 39, 0.7)", border: "1px solid rgba(255,255,255,0.08)", borderRadius: "24px", padding: "40px", backdropFilter: "blur(20px)", boxShadow: "0 20px 40px -20px rgba(0,0,0,0.5)" }}>
        <div style={{ display: "inline-block", padding: "6px 12px", background: "rgba(245, 158, 11, 0.15)", color: "#F59E0B", borderRadius: "999px", fontSize: "12px", fontWeight: 800, marginBottom: "20px" }}>LEGAL</div>
        <h1 style={{ fontSize: "32px", fontWeight: 900, marginBottom: "10px", letterSpacing: "-0.02em" }}>Terms of Service</h1>
        <p style={{ fontSize: "14px", color: "#94A3B8", marginBottom: "40px" }}>Last updated: December 11, 2026</p>

        <div style={{ display: "grid", gap: "30px", lineHeight: 1.8, fontSize: "15px", color: "#CBD5E1" }}>
          <section>
            <h2 style={{ fontSize: "20px", fontWeight: 800, color: "#F8FAFC", marginBottom: "12px" }}>1. Acceptance of Terms</h2>
            <p>By accessing and using TrustMesh, you agree to be bound by these Terms of Service and all applicable Pi Network ecosystem guidelines.</p>
          </section>
          <section>
            <h2 style={{ fontSize: "20px", fontWeight: 800, color: "#F8FAFC", marginBottom: "12px" }}>2. Description of Service</h2>
            <p>TrustMesh is a community-driven security tool. We provide tools to scan Pi wallet addresses for potential risks. The results provided are for informational purposes and should not be considered absolute financial advice.</p>
          </section>
          <section>
            <h2 style={{ fontSize: "20px", fontWeight: 800, color: "#F8FAFC", marginBottom: "12px" }}>3. User Responsibilities</h2>
            <p>You agree to never submit false, malicious, or defamatory reports against legitimate applications or individuals. Abuse of our API endpoints is strictly prohibited.</p>
          </section>
          <section>
            <h2 style={{ fontSize: "20px", fontWeight: 800, color: "#F8FAFC", marginBottom: "12px" }}>4. Limitation of Liability</h2>
            <p>TrustMesh is provided "as is". We do not guarantee that the scanner will detect 100% of scams. We shall not be held liable for any financial losses resulting from your interaction with third-party applications.</p>
          </section>
        </div>

        <div style={{ marginTop: "50px", paddingTop: "20px", borderTop: "1px solid rgba(255,255,255,0.08)" }}>
          <Link href="/" style={{ display: "inline-flex", alignItems: "center", gap: "8px", color: "#F59E0B", textDecoration: "none", fontWeight: 700 }}>
            ← Back to TrustMesh
          </Link>
        </div>
      </div>
    </div>
  );
}
