import "server-only";
import { getSupabase } from "@/lib/supabase";

// Database access for managing portal logins. Tests use fake-store.ts instead.
// These functions do not check the admin session: actions.ts does, before calling logins.ts.

export type NewLogin = {
  client_id: string;
  username: string;
  display_name: string;
  email: string | null;
  passcode_hash: string;
};

export type LoginChange = Partial<{
  passcode_hash: string;
  must_change_passcode: boolean;
  failed_attempts: number;
  locked_until: string | null;
  disabled_at: string | null;
}>;

export type LoginStore = {
  findClient(clientId: string): Promise<{ archived: boolean } | null>;
  countLogins(clientId: string): Promise<number>;
  /** "taken" if another login has this username. */
  insertLogin(login: NewLogin): Promise<"ok" | "taken">;
  /** False if this client has no login with that id. */
  hasLogin(clientId: string, userId: string): Promise<boolean>;
  updateLogin(userId: string, change: LoginChange): Promise<void>;
  revokeSessions(userId: string, now: Date): Promise<void>;
};

function check(error: { message: string } | null, doing: string) {
  if (error) throw new Error(`Could not ${doing}: ${error.message}`);
}

export const supabaseLoginStore: LoginStore = {
  async findClient(clientId) {
    const { data, error } = await getSupabase().from("clients").select("archived_at").eq("id", clientId).maybeSingle();
    check(error, "read the client");
    return data && { archived: data.archived_at !== null };
  },

  async countLogins(clientId) {
    const { count, error } = await getSupabase()
      .from("portal_users")
      .select("id", { count: "exact", head: true })
      .eq("client_id", clientId);
    check(error, "count the client's logins");
    if (count === null) throw new Error("Could not count the client's logins.");
    return count;
  },

  async insertLogin(login) {
    const { error } = await getSupabase().from("portal_users").insert(login);
    if (error?.code === "23505") return "taken";
    check(error, "create the login");
    return "ok";
  },

  async hasLogin(clientId, userId) {
    const { data, error } = await getSupabase()
      .from("portal_users")
      .select("id")
      .eq("id", userId)
      .eq("client_id", clientId)
      .maybeSingle();
    check(error, "read the login");
    return data !== null;
  },

  async updateLogin(userId, change) {
    const { error } = await getSupabase().from("portal_users").update(change).eq("id", userId);
    check(error, "update the login");
  },

  async revokeSessions(userId, now) {
    const { error } = await getSupabase()
      .from("portal_sessions")
      .update({ revoked_at: now.toISOString() })
      .eq("portal_user_id", userId)
      .is("revoked_at", null);
    check(error, "end the login's sessions");
  },
};
