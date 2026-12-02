import Link from "next/link";
import { Card, buttonClass } from "@/components/ui/form";
import { PageHeader } from "@/components/ui/page-header";
import { createLead } from "@/features/crm/actions";
import { LeadForm } from "@/features/crm/components/lead-form";
import { getOptions } from "@/features/crm/queries";
import { today } from "@/lib/dates";

export const metadata = { title: "CRM: New lead" };

export default async function Page() {
  const options = await getOptions();
  return (
    <>
      <PageHeader
        title="Add a lead by hand"
        description="Add outbound leads once you're connected. Website leads arrive on their own."
        actions={
          <Link href="/crm/capture" className={buttonClass("ghost", "rounded-full")}>
            Back to Parse with AI
          </Link>
        }
      />
      <Card>
        <LeadForm action={createLead} options={options} submitLabel="Save lead" defaultFollowUp={today()} />
      </Card>
    </>
  );
}
