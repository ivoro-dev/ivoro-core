import { Suspense } from "react";
import { Sidebar } from "@/components/layout/sidebar";
import { requireAuth } from "@/lib/auth";

// Every dashboard route reads the session at request time, so navigations into it can't be instant.
export const instant = false;

async function AuthGate({ children }: { children: React.ReactNode }) {
  await requireAuth();
  return children;
}

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={null}>
      <AuthGate>
        <div className="min-h-dvh lg:grid lg:grid-cols-[15rem_minmax(0,1fr)]">
          <Sidebar />
          {/* min-w-0 keeps wide content (pipeline, tables) scrolling inside itself instead of widening the page. */}
          <main className="min-w-0 px-4 pt-6 pb-16 sm:px-8 lg:pt-10">{children}</main>
        </div>
      </AuthGate>
    </Suspense>
  );
}
