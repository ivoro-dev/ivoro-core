import { Card } from "@/components/ui/form";
import { PageHeader } from "@/components/ui/page-header";
import { UpdateForm } from "@/features/crm/components/update-form";
import { applyCoreUpdate } from "@/features/crm/update-actions";

export const metadata = { title: "CRM: Apply update" };

export default function Page() {
  return (
    <>
      <PageHeader
        title="Apply update"
        description="Paste the CORE-UPDATE block from the outreach chat. The lead is found from its lead: line."
      />
      <Card>
        <UpdateForm action={applyCoreUpdate.bind(null, null)} showLeadLink />
      </Card>
    </>
  );
}
