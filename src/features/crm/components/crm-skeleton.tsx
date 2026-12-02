import { Bone } from "@/components/ui/form";

/** Same shape as a CRM page header plus a list, so the page doesn't jump when data arrives. */
export function CrmSkeleton() {
  return (
    <div role="status" aria-label="Loading">
      <Bone className="h-9 w-48" />
      <Bone className="mt-3 mb-8 h-4 w-72 max-w-full" />
      <div className="flex flex-col gap-2">
        {Array.from({ length: 5 }, (_, i) => (
          <Bone key={i} className="h-16 w-full rounded-2xl" />
        ))}
      </div>
    </div>
  );
}
