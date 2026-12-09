import type { Metadata } from "next";
import Script from "next/script";

export const metadata: Metadata = {
  title: "TrustMesh — Pi Transaction Shield & Threat Intelligence",
  description:
    "Bilingual Pi Browser security shield for wallets, links, and Memos with live chain checks and unique-reporter intelligence.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ar" dir="rtl">
      <body style={{ margin: 0, padding: 0 }}>
        <Script
          src="https://sdk.minepi.com/pi-sdk.js"
          strategy="beforeInteractive"
        />
        {children}
      </body>
    </html>
  );
}
