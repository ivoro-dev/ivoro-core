import { EmptyState } from "@/components/ui/form";
import { PageHeader } from "@/components/ui/page-header";

export const metadata = { title: "Reels" };

export default function Page() {
  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader title="Reels" description="Upload reels and transcripts to ivoro.dev." />
      <EmptyState title="No reels yet">Uploading reels and their transcripts from here is next on the list.</EmptyState>
    </div>
  );
}
