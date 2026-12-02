import { Suspense } from "react";
import { CrmNav } from "@/features/crm/components/crm-nav";
import { CrmSkeleton } from "@/features/crm/components/crm-skeleton";

export default function CrmLayout({ children }: LayoutProps<"/crm">) {
  return (
    <div className="mx-auto max-w-6xl">
      <CrmNav />
      <Suspense fallback={<CrmSkeleton />}>{children}</Suspense>
    </div>
  );
}
