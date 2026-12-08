import "server-only";
import { timingSafeEqual } from "node:crypto";
import { getSupabase } from "@/lib/supabase";
import { hashToken } from "./auth";
import { portalError } from "./errors";

// Every /api/portal/* route starts here: these routes are outside the admin login (see src/proxy.ts).
//
//   const session = await requirePortalSession(request);
//   if (session instanceof Response) return session;
//
// Then scope every query to session.client.id. Login has no session yet: it uses checkPortalSecret().

export type SessionRecord = {
  id: string;
  expires_at: string;
  revoked_at: string | null;
  user: {
    id: string;
    username: string;
    display_name: string;
    must_change_passcode: boolean;
    disabled_at: string | null;
    client: { id: string; name: string; company: string | null; is_demo: boolean; archived_at: string | null };
  };
};

export type PortalSession = {
  sessionId: string;
  user: { id: string; username: string; displayName: string; mustChangePasscode: boolean };
  client: { id: string; name: string; company: string | null; isDemo: boolean };
};

async function findSession(tokenHash: string): Promise<SessionRecord | null> {
  const { data, error } = await getSupabase()
    .from("portal_sessions")
    .select(
      `id, expires_at, revoked_at,
       user:portal_users!inner(id, username, display_name, must_change_passcode, disabled_at,
         client:clients!inner(id, name, company, is_demo, archived_at))`,
    )
    .eq("token_hash", tokenHash)
    .maybeSingle();
  if (error) throw new Error(`Could not read the portal session: ${error.message}`);
  return data;
}

/** A 401 if the caller is not the portal server, otherwise null. */
export function checkPortalSecret(request: Request): Response | null {
  const secret = process.env.PORTAL_API_SECRET;
  if (!secret) throw new Error("PORTAL_API_SECRET is not set.");
  // Hashing first gives equal lengths, so the comparison time says nothing about the secret.
  const given = hashToken(request.headers.get("x-portal-secret") ?? "");
  if (timingSafeEqual(Buffer.from(given), Buffer.from(hashToken(secret)))) return null;
  return portalError(401, "bad_secret", "The portal could not connect. Please try again later.");
}

const noSession = () => portalError(401, "no_session", "Please log in again.");

export async function requirePortalSession(
  request: Request,
  find = findSession,
  now = new Date(),
): Promise<PortalSession | Response> {
  const refused = checkPortalSecret(request);
  if (refused) return refused;

  const token = /^Bearer (\S+)$/i.exec(request.headers.get("authorization") ?? "")?.[1];
  if (!token) return noSession();
  const session = await find(hashToken(token));
  if (!session) return noSession();

  const { user } = session;
  // Before the revoked check: disabling also revokes, and the client should learn why.
  if (user.disabled_at || user.client.archived_at) {
    return portalError(401, "disabled", "This login is turned off. Message us if you need it back.");
  }
  if (session.revoked_at || new Date(session.expires_at) <= now) return noSession();

  return {
    sessionId: session.id,
    user: {
      id: user.id,
      username: user.username,
      displayName: user.display_name,
      mustChangePasscode: user.must_change_passcode,
    },
    client: { id: user.client.id, name: user.client.name, company: user.client.company, isDemo: user.client.is_demo },
  };
}
