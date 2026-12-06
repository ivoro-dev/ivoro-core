import "server-only";
import { getSupabase } from "@/lib/supabase";
import type { MilestoneRow, ProjectRow, UpdateRow } from "./project-shapes";

// The database reads behind the project routes. An interface so tests can stand in for it.

export type ProjectReader = {
  /** The client's project; with `id`, only if that id is the client's project. */
  projectForClient(clientId: string, id?: string): Promise<ProjectRow | null>;
  milestones(projectId: string): Promise<MilestoneRow[]>;
  /** Published only, newest first. */
  publishedUpdates(projectId: string, limit?: number): Promise<UpdateRow[]>;
};

function check<T>(data: T | null, error: { message: string } | null, what: string) {
  if (error) throw new Error(`Could not read ${what}: ${error.message}`);
  return data;
}

export const supabaseProjectReader: ProjectReader = {
  async projectForClient(clientId, id) {
    let query = getSupabase().from("projects").select("*").eq("client_id", clientId);
    if (id) query = query.eq("id", id);
    const { data, error } = await query.maybeSingle();
    return check(data, error, "the project");
  },
  async milestones(projectId) {
    const { data, error } = await getSupabase()
      .from("milestones")
      .select("*")
      .eq("project_id", projectId)
      .order("position");
    return check(data, error, "the milestones") ?? [];
  },
  async publishedUpdates(projectId, limit) {
    let query = getSupabase()
      .from("updates")
      .select("*")
      .eq("project_id", projectId)
      .not("published_at", "is", null)
      .order("published_at", { ascending: false });
    if (limit) query = query.limit(limit);
    const { data, error } = await query;
    return check(data, error, "the updates") ?? [];
  },
};
