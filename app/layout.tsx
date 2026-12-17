import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Sparkline Coach \u2014 What Is vs. What Could Be",
  description: "See the shape of your talk, find your S.T.A.R. moment, and get coaching inspired by Nancy Duarte's storytelling model. A tool by King Tuerto.",
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#FBF7EF" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
