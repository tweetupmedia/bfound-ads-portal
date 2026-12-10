import type { Metadata } from "next";
import Link from "next/link";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "bfound Ads | Launch Google and Meta campaigns",
  description:
    "Tell us about your business and bfound builds and launches your Google Ads and Meta Ads campaigns.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col font-sans">
        <header className="border-b border-line bg-white">
          <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-4">
            <Link href="/" className="text-xl font-bold tracking-tight text-ink">
              bfound<span className="text-brand">.</span>
              <span className="ml-2 rounded-md bg-ink px-2 py-0.5 text-xs font-semibold text-white align-middle">
                ADS
              </span>
            </Link>
            <Link
              href="/start"
              className="rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white hover:bg-brand-dark"
            >
              Start your campaign
            </Link>
          </div>
        </header>
        <main className="flex-1">{children}</main>
        <footer className="border-t border-line bg-white">
          <div className="mx-auto max-w-6xl px-6 py-6 text-sm text-muted">
            © bfound Global. Performance marketing on Google and Meta.
          </div>
        </footer>
      </body>
    </html>
  );
}
