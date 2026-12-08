import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Solana Wrapped 2026",
  description: "Your year on Solana, wrapped. Discover your on-chain story.",
  metadataBase: new URL("https://solana-wrapped.vercel.app"),
  openGraph: {
    title: "Solana Wrapped 2026",
    description: "Your year on Solana, wrapped.",
    type: "website",
  },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}