"use client";

import { Bone } from "@/components/ui/form";
import type { AddedBy } from "@/lib/supabase/database.types";
import { ADDED_BY } from "../added-by";
import { saveAddedBy, useSavedAddedBy } from "./use-added-by";

/** A Danish | Uswa switch above the saved person's view. Both views are rendered on the server. */
export function PersonView({ views }: { views: Record<AddedBy, React.ReactNode> }) {
  const person = useSavedAddedBy();
  // Not known until the browser has read localStorage: don't flash the other person's list.
  if (!person) return <Bone className="h-64 w-full rounded-3xl" />;

  return (
    <>
      <div role="group" aria-label="Whose follow-ups" className="mb-4 flex w-fit gap-1 rounded-full border border-border bg-surface p-1">
        {(Object.keys(ADDED_BY) as AddedBy[]).map((key) => (
          <button
            key={key}
            type="button"
            aria-pressed={key === person}
            onClick={() => saveAddedBy(key)}
            className={`rounded-full px-4 py-1.5 text-sm font-medium transition-colors ${
              key === person ? "bg-raised text-foreground" : "text-muted hover:text-foreground"
            }`}
          >
            {ADDED_BY[key]}
          </button>
        ))}
      </div>
      {views[person]}
    </>
  );
}
