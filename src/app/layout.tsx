import type { Metadata } from "next";
import { Inter, Source_Serif_4 } from "next/font/google";
import "./globals.css";

const inter = Inter({ subsets: ["latin", "cyrillic"], variable: "--font-inter" });
const serif = Source_Serif_4({ subsets: ["latin", "cyrillic"], variable: "--font-serif" });

export const metadata: Metadata = {
  title: "TeamClaude",
  description: "Олон хүний Claude Code-ийг нэг CEO agent-аар зохицуулах",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="mn" className={`${inter.variable} ${serif.variable}`}>
      <body className="font-sans antialiased">{children}</body>
    </html>
  );
}
