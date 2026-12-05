import "server-only";
import { getSupabase } from "@/lib/supabase";

// Database access for the portal's auth routes. Tests use fake-store.ts instead.

export type LoginUser = {
  id: string;
  client_id: string;
  username: string;
  passcode_hash: string;
  must_change_passcode: boolean;
  failed_attempts: number;
  locked_until: string | null;
  /** disabled_at is set, or the client is archived. */
  disabled: boolean;
};

export type AttemptState = { failedAttempts: number; lockedUntil: string | null };

export type AuthEvent = {
  type: "login" | "login_failed" | "passcode_changed";
  portal_user_id: string | null;
  client_id: string | null;
  meta: {
    username: string;
    ip?: string;
    reason?: "wrong" | "locked" | "disabled" | "wrong_current";
    /** When the login request began. A lock on an unknown username is timed from this, as a real one is. */
    at?: string;
  };
};

export type PortalStore = {
  findUserByUsername(username: string): Promise<LoginUser | null>;
  findUserById(id: string): Promise<LoginUser | null>;
  /** login and login_failed events with this meta.ip since `since`. */
  countTries(ip: string, since: Date): Promise<number>;
  /** Times of "wrong" tries on a username with no account, oldest first, newest 500. */
  unknownTries(username: string): Promise<Date[]>;
  /** Writes `next` only if failed_attempts still equals `expected`. False if another request got there first. */
  claimAttempt(userId: string, expected: number, next: AttemptState): Promise<boolean>;
  clearAttempts(userId: string): Promise<void>;
  recordLogin(userId: string, now: Date): Promise<void>;
  createSession(userId: string, tokenHash: string, expiresAt: Date): Promise<void>;
  revokeSession(sessionId: string, now: Date): Promise<void>;
  revokeOtherSessions(userId: string, keepSessionId: string, now: Date): Promise<void>;
  /** Also sets must_change_passcode false and clears the failed tries. */
  setPasscode(userId: string, passcodeHash: string): Promise<void>;
  logEvent(event: AuthEvent): Promise<void>;
};

/** Every database error is thrown: a limit that cannot be checked must not let a try through. */
function check(error: { message: string } | null, doing: string) {
  if (error) throw new Error(`Could not ${doing}: ${error.message}`);
}

async function findUser(column: "id" | "username", value: string): Promise<LoginUser | null> {
  const { data, error } = await getSupabase()
    .from("portal_users")
    .select(
      `id, client_id, username, passcode_hash, must_change_passcode, failed_attempts, locked_until, disabled_at,
       client:clients!inner(archived_at)`,
    )
    .eq(column, value)
    .maybeSingle();
  check(error, "read the portal user");
  if (!data) return null;
  const { disabled_at, client, ...user } = data;
  return { ...user, disabled: Boolean(disabled_at || client.archived_at) };
}

export const supabaseStore: PortalStore = {
  findUserByUsername: (username) => findUser("username", username),
  findUserById: (id) => findUser("id", id),

  async countTries(ip, since) {
    const { count, error } = await getSupabase()
      .from("portal_events")
      .select("id", { count: "exact", head: true })
      .in("type", ["login", "login_failed"])
      .eq("meta->>ip", ip)
      .gte("created_at", since.toISOString());
    check(error, "count login tries");
    if (count === null) throw new Error("Could not count login tries.");
    return count;
  },

  async unknownTries(username) {
    const { data, error } = await getSupabase()
      .from("portal_events")
      .select("created_at, meta")
      .eq("type", "login_failed")
      .is("portal_user_id", null)
      .eq("meta->>username", username)
      .eq("meta->>reason", "wrong")
      .order("created_at", { ascending: false })
      .limit(500);
    check(error, "read past login tries");
    return (data ?? [])
      .map((row) => new Date(typeof row.meta.at === "string" ? row.meta.at : row.created_at))
      .reverse();
  },

  async claimAttempt(userId, expected, next) {
    const { data, error } = await getSupabase()
      .from("portal_users")
      .update({ failed_attempts: next.failedAttempts, locked_until: next.lockedUntil })
      .eq("id", userId)
      .eq("failed_attempts", expected)
      .select("id");
    check(error, "record the login try");
    return data?.length === 1;
  },

  async clearAttempts(userId) {
    const { error } = await getSupabase()
      .from("portal_users")
      .update({ failed_attempts: 0, locked_until: null })
      .eq("id", userId);
    check(error, "clear failed tries");
  },

  async recordLogin(userId, now) {
    const { error } = await getSupabase()
      .from("portal_users")
      .update({ last_login_at: now.toISOString() })
      .eq("id", userId);
    check(error, "record the login");
  },

  async createSession(userId, tokenHash, expiresAt) {
    const { error } = await getSupabase()
      .from("portal_sessions")
      .insert({ portal_user_id: userId, token_hash: tokenHash, expires_at: expiresAt.toISOString() });
    check(error, "create the session");
  },

  async revokeSession(sessionId, now) {
    const { error } = await getSupabase()
      .from("portal_sessions")
      .update({ revoked_at: now.toISOString() })
      .eq("id", sessionId)
      .is("revoked_at", null);
    check(error, "revoke the session");
  },

  async revokeOtherSessions(userId, keepSessionId, now) {
    const { error } = await getSupabase()
      .from("portal_sessions")
      .update({ revoked_at: now.toISOString() })
      .eq("portal_user_id", userId)
      .neq("id", keepSessionId)
      .is("revoked_at", null);
    check(error, "revoke other sessions");
  },

  async setPasscode(userId, passcodeHash) {
    const { error } = await getSupabase()
      .from("portal_users")
      .update({ passcode_hash: passcodeHash, must_change_passcode: false, failed_attempts: 0, locked_until: null })
      .eq("id", userId);
    check(error, "save the new passcode");
  },

  async logEvent(event) {
    const { error } = await getSupabase().from("portal_events").insert(event);
    check(error, "log the portal event");
  },
};
