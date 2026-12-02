import { EmptyState } from "@/components/ui/form";
import { PageHeader } from "@/components/ui/page-header";

export const metadata = { title: "Blog" };

export default function Page() {
  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader title="Blog" description="Write and publish posts to ivoro.dev." />
      <EmptyState title="No posts yet">Writing and publishing posts from here is next on the list. Posts you publish will appear on ivoro.dev.</EmptyState>
    </div>
  );
}
