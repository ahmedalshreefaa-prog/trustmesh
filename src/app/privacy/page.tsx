import Link from "next/link";

export default function PrivacyPolicy() {
  return (
    <div style={{ minHeight: "100vh", background: "#0B0F19", color: "#F8FAFC", padding: "40px 20px", fontFamily: "system-ui, -apple-system, sans-serif" }}>
      <div style={{ maxWidth: "800px", margin: "0 auto", background: "rgba(19, 25, 39, 0.7)", border: "1px solid rgba(255,255,255,0.08)", borderRadius: "24px", padding: "40px", backdropFilter: "blur(20px)", boxShadow: "0 20px 40px -20px rgba(0,0,0,0.5)" }}>
        <div style={{ display: "inline-block", padding: "6px 12px", background: "rgba(139, 92, 246, 0.15)", color: "#8B5CF6", borderRadius: "999px", fontSize: "12px", fontWeight: 800, marginBottom: "20px" }}>LEGAL</div>
        <h1 style={{ fontSize: "32px", fontWeight: 900, marginBottom: "10px", letterSpacing: "-0.02em" }}>Privacy Policy</h1>
        <p style={{ fontSize: "14px", color: "#94A3B8", marginBottom: "40px" }}>Last updated: December 11, 2026</p>

        <div style={{ display: "grid", gap: "30px", lineHeight: 1.8, fontSize: "15px", color: "#CBD5E1" }}>
          <section>
            <h2 style={{ fontSize: "20px", fontWeight: 800, color: "#F8FAFC", marginBottom: "12px" }}>1. Introduction</h2>
            <p>TrustMesh ("we", "our", or "us") is committed to protecting your privacy. This Privacy Policy explains how we collect, use, and safeguard your information when you use our application within the Pi Browser ecosystem.</p>
          </section>
          <section>
            <h2 style={{ fontSize: "20px", fontWeight: 800, color: "#F8FAFC", marginBottom: "12px" }}>2. Information We Collect</h2>
            <p>We do not collect any personal identifying information (PII) such as your email address, phone number, or real name. When you authenticate using the Pi SDK, we only receive your Pi Network Username and User ID (UID) to provide core features like submitting community reports and tracking reputation.</p>
          </section>
          <section>
            <h2 style={{ fontSize: "20px", fontWeight: 800, color: "#F8FAFC", marginBottom: "12px" }}>3. How We Use Your Information</h2>
            <p>The limited information we receive is used solely to authenticate you securely, prevent spam, and display your public alias. We never sell or share your data with third parties.</p>
          </section>
          <section>
            <h2 style={{ fontSize: "20px", fontWeight: 800, color: "#F8FAFC", marginBottom: "12px" }}>4. Data Security</h2>
            <p>We use industry-standard security measures, including Rate Limiting and JWT token verification. We never ask for your Pi Network Passphrase, and you should never enter it outside the official Pi Wallet.</p>
          </section>
        </div>

        <div style={{ marginTop: "50px", paddingTop: "20px", borderTop: "1px solid rgba(255,255,255,0.08)" }}>
          <Link href="/" style={{ display: "inline-flex", alignItems: "center", gap: "8px", color: "#8B5CF6", textDecoration: "none", fontWeight: 700 }}>
            ← Back to TrustMesh
          </Link>
        </div>
      </div>
    </div>
  );
}
