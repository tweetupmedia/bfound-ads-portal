import type { Metadata } from "next";
import Link from "next/link";
import { Outfit, Geist_Mono } from "next/font/google";
import "./globals.css";

const outfit = Outfit({ variable: "--font-outfit", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "befound ads",
  description: "befound's internal tool for running Google and Meta ads.",
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${outfit.variable} ${geistMono.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col font-sans">
        <header className="border-b border-line bg-white">
          <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-4">
            <Link href="/app" className="flex items-baseline gap-2 text-2xl font-bold lowercase tracking-tight text-ink">
              befound
              <span className="rounded-md bg-ink px-2 py-0.5 text-xs font-semibold tracking-wide text-white">
                ads
              </span>
            </Link>
            <span className="text-sm text-muted">internal</span>
          </div>
        </header>
        <main className="flex-1">{children}</main>
        <footer className="border-t border-line bg-white">
          <div className="mx-auto max-w-6xl px-6 py-6 text-sm text-muted">
            befound global · internal tool
          </div>
        </footer>
      </body>
    </html>
  );
}
