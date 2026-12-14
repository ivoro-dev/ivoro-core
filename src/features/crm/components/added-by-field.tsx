"use client";

import { useEffect, useRef, useState } from "react";
import { Field, inputClass } from "@/components/ui/form";
import type { AddedBy } from "@/lib/supabase/database.types";
import { ADDED_BY, parseAddedBy } from "../added-by";
import { saveAddedBy, useSavedAddedBy } from "./use-added-by";

/**
 * "Added by" select. On a new lead (no `current`) it starts on the saved person and saves every change.
 * On an existing lead it shows that lead's value and leaves the saved choice alone.
 */
export function AddedByField({ current, submitted, result }: { current?: AddedBy; submitted?: string; result: unknown }) {
  const saved = useSavedAddedBy();
  const [picked, setPicked] = useState<AddedBy | null>(submitted ? parseAddedBy(submitted) : null);
  const value = picked ?? current ?? saved ?? "danish";
  const ref = useRef<HTMLSelectElement>(null);

  // React resets the form after an action, which can put the select back on its first option.
  useEffect(() => {
    if (ref.current) ref.current.value = value;
  }, [value, result]);

  return (
    <Field label="Added by">
      <select
        ref={ref}
        name="added_by"
        value={value}
        onChange={(e) => {
          const next = parseAddedBy(e.target.value);
          setPicked(next);
          if (!current) saveAddedBy(next);
        }}
        className={inputClass}
      >
        {Object.entries(ADDED_BY).map(([key, label]) => (
          <option key={key} value={key}>
            {label}
          </option>
        ))}
      </select>
    </Field>
  );
}
