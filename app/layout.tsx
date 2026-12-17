import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Morning Brief | Service operations",
  description: "A data-quality-aware morning operations brief.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      {/* Extensions may add attributes before React hydrates; keep suppression on this element only. */}
      <body suppressHydrationWarning>{children}</body>
    </html>
  );
}
