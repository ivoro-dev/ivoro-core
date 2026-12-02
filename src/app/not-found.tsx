import Link from "next/link";
import { Monogram } from "@/components/brand/monogram";
import { buttonClass } from "@/components/ui/form";

export default function NotFound() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-4 p-6 text-center">
      <Monogram className="h-10 w-10 text-muted/40" />
      <h1 className="text-2xl font-semibold tracking-[-0.02em]">This page doesn&apos;t exist</h1>
      <p className="max-w-sm text-sm text-muted">The link may be old, or the lead was deleted.</p>
      <Link href="/crm" className={buttonClass("secondary", "mt-2 rounded-full px-5")}>
        Back to today
      </Link>
    </main>
  );
}
