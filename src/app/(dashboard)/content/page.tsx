import { EmptyState } from "@/components/ui/form";
import { PageHeader } from "@/components/ui/page-header";

export const metadata = { title: "Content" };

export default function Page() {
  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader title="Content" description="Blog posts and reels for ivoro.dev." />
      <EmptyState title="Content tools are on the way">Blog posts and reels will be managed here and pulled into ivoro.dev.</EmptyState>
    </div>
  );
}
