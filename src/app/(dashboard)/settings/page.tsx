import { Suspense } from "react";
import { Bone } from "@/components/ui/form";
import { PageHeader } from "@/components/ui/page-header";
import { OptionsEditor } from "@/features/crm/components/options-editor";

export const metadata = { title: "Settings" };

export default function Page() {
  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader
        title="Settings"
        description="The lists your CRM uses. Stages are fixed. The rest you can rename, reorder, add to or archive, and archived options stay on old records."
      />
      <Suspense
        fallback={
          <div role="status" aria-label="Loading" className="flex flex-col gap-6">
            {Array.from({ length: 3 }, (_, i) => (
              <Bone key={i} className="h-64 w-full rounded-2xl" />
            ))}
          </div>
        }
      >
        <OptionsEditor />
      </Suspense>
    </div>
  );
}
