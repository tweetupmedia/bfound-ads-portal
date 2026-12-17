import { Suspense } from "react";
import { PageSkeleton } from "@/components/ui";

// Everything under /app reads the login cookie, so it renders at request time.
export default function AppLayout({ children }: LayoutProps<"/app">) {
  return (
    <Suspense fallback={<PageSkeleton />}>{children}</Suspense>
  );
}
