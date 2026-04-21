import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import { Toaster } from "@/components/ui/toaster";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "ShiftPilot — Intelligent Staff Scheduling",
    template: "%s | ShiftPilot",
  },
  description:
    "Automatically generate optimized staff schedules with constraint-based rules, AI assistance, and fairness-aware shift distribution. Built for hospitals, clinics, and multi-team organizations.",
  keywords: [
    "staff scheduling",
    "shift planning",
    "workforce management",
    "nurse scheduling",
    "hospital scheduling",
    "automated scheduling",
  ],
  openGraph: {
    title: "ShiftPilot — Intelligent Staff Scheduling",
    description: "Automated, constraint-based staff scheduling for healthcare and beyond.",
    type: "website",
    url: "https://shiftpilot.app",
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={inter.variable} suppressHydrationWarning>
      <body className="min-h-screen bg-background font-sans antialiased">
        {children}
        <Toaster />
      </body>
    </html>
  );
}
