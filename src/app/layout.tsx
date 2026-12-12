import type { Metadata } from "next";
import { Fira_Code, Fira_Sans } from "next/font/google";
import { HiringStoreProvider } from "@/lib/storage/store";
import "./globals.css";

const firaSans = Fira_Sans({
  subsets: ["latin", "latin-ext", "cyrillic"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-sans",
  display: "swap",
});

const firaCode = Fira_Code({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: "hirescore | Evidence-Cited Screening & Interview Cockpit",
  description:
    "Pre-hire candidate screening anchored in exact verbatim CV quotes, weighted Must-Have vs. Nice-to-Have rubrics, blind review, and conflict-free interview scheduling.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${firaSans.variable} ${firaCode.variable}`}>
      <body className="min-h-screen bg-[#f5f9fc] text-slate-900 selection:bg-sky-200 selection:text-slate-900">
        <HiringStoreProvider>{children}</HiringStoreProvider>
      </body>
    </html>
  );
}
