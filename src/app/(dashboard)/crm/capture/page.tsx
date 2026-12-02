import { PageHeader } from "@/components/ui/page-header";
import { CaptureFlow } from "@/features/crm/components/capture-flow";
import { getOptions } from "@/features/crm/queries";
import { today } from "@/lib/dates";

export const metadata = { title: "CRM: New lead" };

export default async function Page() {
  const options = await getOptions();
  return (
    <>
      <PageHeader
        title="New lead"
        description="Paste a connected prospect's profile. Gemini fills the lead, you check it and save. Or fill it by hand."
      />
      <CaptureFlow options={options} defaultFollowUp={today()} />
    </>
  );
}
