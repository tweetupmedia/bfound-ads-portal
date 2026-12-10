import { Suspense } from "react";

// Everything under /app reads the login cookie, so it renders at request time.
export default function AppLayout({ children }: LayoutProps<"/app">) {
  return (
    <Suspense fallback={<div className="mx-auto max-w-6xl px-6 py-16 text-muted">Loading...</div>}>{children}</Suspense>
  );
}
