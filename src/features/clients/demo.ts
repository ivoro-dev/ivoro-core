import "server-only";
import { crmDb } from "@/features/crm/db";
import { createLogin, type Issued, type Refused } from "./logins";
import { demoContent } from "./demo-data";
import { fillProject, must } from "./demo-seed";

// The demo client for sales calls. Callers (actions) check the admin session first.

/** Creates the demo client, its login and sample project. One only. */
export async function createDemoClient(): Promise<(Issued & { clientId: string }) | Refused> {
  const db = await crmDb();
  const existing = must(await db.from("clients").select("id").eq("is_demo", true).limit(1), "look for the demo client");
  if (existing.length) return { error: "The demo client already exists." };

  const c = demoContent();
  const client = must(await db.from("clients").insert(c.client).select("id").single(), "add the demo client");
  try {
    await fillProject(db, client.id);
    const login = await createLogin(client.id, { username: c.login.username, displayName: c.login.displayName, email: "" });
    if ("error" in login) throw new Error(login.error);
    return { ...login, clientId: client.id };
  } catch (e) {
    // No half-made demo client: remove it so the button works again.
    await db.from("projects").delete().eq("client_id", client.id);
    await db.from("portal_users").delete().eq("client_id", client.id);
    await db.from("clients").delete().eq("id", client.id);
    throw e;
  }
}

/** Puts the demo project back to its starting sample data. Keeps the client and its login. */
export async function resetDemoData(clientId: string): Promise<Refused | null> {
  const db = await crmDb();
  const client = await db.from("clients").select("id, is_demo").eq("id", clientId).maybeSingle();
  if (client.error) throw new Error(`Could not read the client: ${client.error.message}`);
  if (!client.data?.is_demo) return { error: "Only the demo client can be reset." };
  await fillProject(db, clientId);
  return null;
}
