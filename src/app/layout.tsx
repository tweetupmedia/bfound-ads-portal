import type { Metadata } from "next";
import Link from "next/link";
import { Outfit, Geist_Mono } from "next/font/google";
import "./globals.css";

const outfit = Outfit({ variable: "--font-outfit", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "befound ads | Launch Google and Meta campaigns",
  description:
    "Tell us about your business and befound builds and launches your Google Ads and Meta Ads campaigns.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${outfit.variable} ${geistMono.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col font-sans">
        <header className="border-b border-line bg-white">
          <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-4">
            <Link href="/" className="flex items-baseline gap-2 text-2xl font-bold lowercase tracking-tight text-ink">
              befound
              <span className="rounded-md bg-ink px-2 py-0.5 text-xs font-semibold tracking-wide text-white">
                ads
              </span>
            </Link>
            <nav className="flex items-center gap-5">
              <Link href="/app" className="text-sm font-medium text-ink hover:underline">
                Client portal
              </Link>
              <Link
                href="/start"
                className="rounded-full bg-brand px-5 py-2 text-sm font-semibold text-white hover:bg-brand-dark"
              >
                Start your campaign
              </Link>
            </nav>
          </div>
        </header>
        <main className="flex-1">{children}</main>
        <footer className="border-t border-line bg-white">
          <div className="mx-auto max-w-6xl px-6 py-6 text-sm text-muted">
            © befound global. Performance marketing on Google and Meta.
          </div>
        </footer>
      </body>
    </html>
  );
}
