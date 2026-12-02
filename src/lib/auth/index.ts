import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { SESSION_COOKIE, verifySessionToken } from "./session";

export async function isLoggedIn() {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  // The expiry check reads the clock; with Cache Components that must happen at request time.
  await connection();
  return verifySessionToken(token);
}

// Call at the top of protected layouts, pages and server actions.
export async function requireAuth() {
  if (!(await isLoggedIn())) redirect("/login");
}
