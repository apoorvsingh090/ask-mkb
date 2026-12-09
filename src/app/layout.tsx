import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "मन की बात Archives — Ask the Mann Ki Baat archive anything",
  description:
    "An AI agent grounded in every word of the Mann Ki Baat broadcasts — every episode, every transcript in both scripts, every timestamp citable. Unofficial research tool.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="grain antialiased">{children}</body>
    </html>
  );
}
