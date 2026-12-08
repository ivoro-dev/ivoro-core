import "server-only";
import type { getSupabase } from "@/lib/supabase";
import { demoContent } from "./demo-data";

// Writes the demo client's sample project. No session check here: the callers (demo.ts) do that.

type Db = ReturnType<typeof getSupabase>;

export function must<T>(result: { data: T; error: { message: string } | null }, doing: string): NonNullable<T> {
  if (result.error || result.data === null || result.data === undefined) {
    throw new Error(`Could not ${doing}: ${result.error?.message ?? "no data"}`);
  }
  return result.data as NonNullable<T>;
}

/** Replaces the demo client's project and everything in it with fresh sample data. */
export async function fillProject(db: Db, clientId: string) {
  const c = demoContent();
  // Deleting the project removes its milestones, updates, needs, approvals and files rows.
  must(await db.from("projects").delete().eq("client_id", clientId).select("id"), "clear the demo project");
  const project = must(await db.from("projects").insert({ client_id: clientId, ...c.project }).select("id").single(), "add the demo project");

  const milestones = must(
    await db.from("milestones").insert(c.milestones.map((m, i) => ({ project_id: project.id, position: i + 1, currency: "USD", ...m }))).select("id, position"),
    "add the demo milestones",
  );
  const design = milestones.find((m) => m.position === 2)!;
  const now = Date.now();
  must(
    await db.from("updates").insert(c.updates.map((u) => ({ project_id: project.id, body: u.body, published_at: new Date(now - u.daysAgo * 86_400_000).toISOString() }))).select("id"),
    "add the demo updates",
  );
  must(await db.from("needs").insert(c.needs.map((n) => ({ project_id: project.id, ...n }))).select("id"), "add the demo needs");
  must(
    await db
      .from("approvals")
      .insert(
        c.approvals.map((a) => ({
          project_id: project.id,
          milestone_id: a.title === "Homepage design" ? design.id : null,
          title: a.title,
          details: a.details,
          link_url: a.link_url,
          // Same keys on every row: a batch insert sends null for a key some rows lack.
          status: a.decided ? ("approved" as const) : ("pending" as const),
          decided_at: a.decided ? new Date(now - 13 * 86_400_000).toISOString() : null,
        })),
      )
      .select("id"),
    "add the demo approvals",
  );
}
