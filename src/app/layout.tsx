import type { Metadata } from "next";
import React from "react";

export const metadata: Metadata = {
  title: "TrustMesh — Pi Network Security Utility",
  description:
    "Real-time link and wallet scanner, Memo Guardian, theft evidence reporting, and interactive security micro-checks for Pi Network.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ar" dir="rtl">
      <head>
        <script src="https://sdk.minepi.com/pi-sdk.js" async />
      </head>
      <body
        style={{
          margin: 0,
          backgroundColor: "#f3f4f6",
          color: "#111827",
          fontFamily:
            'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
        }}
      >
        {children}
      </body>
    </html>
  );
}
