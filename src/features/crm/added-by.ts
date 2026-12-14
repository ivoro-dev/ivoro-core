import type { AddedBy } from "@/lib/supabase/database.types";

/** Who added a lead. Fixed: the database checks these two values. */
export const ADDED_BY: Record<AddedBy, string> = { danish: "Danish", uswa: "Uswa" };

/** localStorage key for the person this browser is working as. */
export const ADDED_BY_KEY = "ivoro-core:added-by";

/** A saved or unknown value as a person; Danish is the default. */
export function parseAddedBy(value: string | null | undefined): AddedBy {
  return value === "uswa" ? "uswa" : "danish";
}
