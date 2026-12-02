import Link from "next/link";
import { EmptyState, buttonClass } from "@/components/ui/form";
import { PageHeader } from "@/components/ui/page-header";

export const metadata = { title: "Overview" };

export default function Page() {
  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader title="Overview" description="Your studio at a glance: leads, pipeline and content." />
      <EmptyState
        title="The overview is coming soon"
        action={
          <Link href="/crm" className={buttonClass("secondary", "rounded-full px-5")}>
            Go to today&apos;s follow-ups
          </Link>
        }
      >
        It will show what&apos;s due today, the pipeline by stage and open deal value. Until then, the CRM has it all.
      </EmptyState>
    </div>
  );
}
