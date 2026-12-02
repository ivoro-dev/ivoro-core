import "server-only";
import { requireAuth } from "@/lib/auth";
import { getSupabase } from "@/lib/supabase";

/** Supabase client for dashboard code. Checks the session first, every time. */
export async function crmDb() {
  await requireAuth();
  return getSupabase();
}

/** Turns a Supabase error into a message for the UI. */
export function dbErrorMessage(error: { code?: string; message: string }) {
  if (error.code === "23505") return "That name is already used in this list.";
  if (error.code === "23514") return error.message; // our own rule messages from the triggers
  if (error.code === "23503") return "This item is still in use.";
  return `Database error: ${error.message}`;
}
