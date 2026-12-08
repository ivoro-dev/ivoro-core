import "server-only";
import { crmDb } from "@/features/crm/db";

const LOGIN = "id, username, display_name, email, must_change_passcode, locked_until, last_login_at, disabled_at";

function unwrap<T>(result: { data: T | null; error: { message: string } | null }): T {
  if (result.error) throw new Error(result.error.message);
  return result.data as T;
}

export async function getClients() {
  const db = await crmDb();
  return unwrap(
    await db.from("clients").select(`id, name, company, archived_at, is_demo, logins:portal_users(${LOGIN})`).order("name"),
  );
}

export async function getClient(id: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const db = await crmDb();
  const { data, error } = await db
    .from("clients")
    .select(`id, name, company, archived_at, is_demo, lead:leads(id, name), logins:portal_users(${LOGIN})`)
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data;
}

export type Login = Awaited<ReturnType<typeof getClients>>[number]["logins"][number];

/** For the "CRM lead" choice on a new client. */
export async function getLeadChoices() {
  const db = await crmDb();
  return unwrap(await db.from("leads").select("id, name, business_name").order("name").limit(1000));
}

const PROJECT = "id, client_id, name, status, phase, next_step, started_on, target_date";

export async function getProjectForClient(clientId: string) {
  if (!/^[0-9a-f-]{36}$/i.test(clientId)) return null;
  const db = await crmDb();
  const { data, error } = await db.from("projects").select(PROJECT).eq("client_id", clientId).maybeSingle();
  if (error) throw new Error(error.message);
  return data;
}

export async function getMilestones(projectId: string) {
  const db = await crmDb();
  return unwrap(
    await db
      .from("milestones")
      .select("id, position, title, scope, amount_cents, currency, status, payment_status, payment_url, due_on, paid_on")
      .eq("project_id", projectId)
      .order("position"),
  );
}

export type Milestone = Awaited<ReturnType<typeof getMilestones>>[number];
export type Project = NonNullable<Awaited<ReturnType<typeof getProjectForClient>>>;

export async function getUpdates(projectId: string) {
  const db = await crmDb();
  return unwrap(
    await db
      .from("updates")
      .select("id, body, published_at, created_at, updated_at")
      .eq("project_id", projectId)
      .order("created_at", { ascending: false }),
  );
}

export type ProjectUpdate = Awaited<ReturnType<typeof getUpdates>>[number];

export async function getNeeds(projectId: string) {
  const db = await crmDb();
  return unwrap(
    await db
      .from("needs")
      .select("id, title, details, status, due_on, created_at")
      .eq("project_id", projectId)
      .order("created_at"),
  );
}

export async function getApprovals(projectId: string) {
  const db = await crmDb();
  return unwrap(
    await db
      .from("approvals")
      .select(
        "id, milestone_id, title, details, link_url, status, client_note, decided_at, created_at, decider:portal_users(display_name, username)",
      )
      .eq("project_id", projectId)
      .order("created_at", { ascending: false }),
  );
}

export type Need = Awaited<ReturnType<typeof getNeeds>>[number];
export type Approval = Awaited<ReturnType<typeof getApprovals>>[number];

export async function getFiles(projectId: string) {
  const db = await crmDb();
  return unwrap(
    await db
      .from("files")
      .select(
        "id, name, size_bytes, mime, uploaded_by, upload_status, created_at, need:needs(title), approval:approvals(title)",
      )
      .eq("project_id", projectId)
      .order("created_at", { ascending: false }),
  );
}

export type ProjectFile = Awaited<ReturnType<typeof getFiles>>[number];

/** What the client did in the portal, newest first. */
export async function getClientActivity(clientId: string, limit = 30) {
  if (!/^[0-9a-f-]{36}$/i.test(clientId)) return [];
  const db = await crmDb();
  return unwrap(
    await db
      .from("portal_events")
      .select("id, type, meta, created_at")
      .eq("client_id", clientId)
      .order("created_at", { ascending: false })
      .limit(limit),
  );
}

export type ClientEvent = Awaited<ReturnType<typeof getClientActivity>>[number];
