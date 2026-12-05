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
    await db.from("clients").select(`id, name, company, archived_at, logins:portal_users(${LOGIN})`).order("name"),
  );
}

export async function getClient(id: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const db = await crmDb();
  const { data, error } = await db
    .from("clients")
    .select(`id, name, company, archived_at, lead:leads(id, name), logins:portal_users(${LOGIN})`)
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
