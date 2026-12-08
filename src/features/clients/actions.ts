"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { crmDb, dbErrorMessage } from "@/features/crm/db";
import * as p from "@/features/crm/parse";
import type { FormState } from "@/features/crm/types";
import { requireAuth } from "@/lib/auth";
import { createDemoClient, resetDemoData } from "./demo";
import { createLogin, resetPasscode, setLoginDisabled } from "./logins";

/** `passcode` is returned once, to be shown to the admin. It is not stored anywhere. */
export type LoginState = FormState & { username?: string; passcode?: string };

export async function createClient(_prev: FormState, fd: FormData): Promise<FormState> {
  const db = await crmDb();
  let id: string;
  try {
    const client = {
      name: p.required(fd, "name", "Name", 200),
      company: p.text(fd, "company", 200),
      lead_id: p.uuid(p.text(fd, "lead_id")),
    };
    const { data, error } = await db.from("clients").insert(client).select("id").single();
    if (error) return { error: dbErrorMessage(error), values: p.formValues(fd) };
    id = data.id;
  } catch (e) {
    if (e instanceof p.InputError) return { error: e.message, values: p.formValues(fd) };
    throw e;
  }
  redirect(`/clients/${id}`);
}

// logins.ts does not check the admin session, so every action below does that first.

export async function createClientLogin(clientId: string, _prev: LoginState, fd: FormData): Promise<LoginState> {
  await requireAuth();
  const values = p.formValues(fd);
  let input: { username: string; displayName: string; email: string };
  try {
    input = {
      username: p.required(fd, "username", "Username", 100),
      displayName: p.required(fd, "display_name", "Display name", 200),
      email: p.email(p.text(fd, "email", 320)) ?? "",
    };
  } catch (e) {
    if (e instanceof p.InputError) return { error: e.message, values };
    throw e;
  }
  const result = await createLogin(clientId, input);
  if ("error" in result) return { error: result.error, values };
  refresh();
  return { ok: true, ...result };
}

export async function resetClientPasscode(clientId: string, userId: string): Promise<LoginState> {
  await requireAuth();
  const result = await resetPasscode(clientId, userId);
  if ("error" in result) return { error: result.error };
  refresh();
  return { ok: true, ...result };
}

export async function setClientLoginDisabled(clientId: string, userId: string, disabled: boolean) {
  await requireAuth();
  const { error } = await setLoginDisabled(clientId, userId, disabled);
  if (error) throw new Error(error);
  refresh();
}

/** Makes the demo client for sales calls. Returns the login to show once, like a new client login. */
export async function createDemo(): Promise<LoginState> {
  await requireAuth();
  const result = await createDemoClient();
  if ("error" in result) return { error: result.error };
  const { clientId, ...issued } = result;
  void clientId;
  refresh();
  return { ok: true, ...issued };
}

export async function resetDemo(clientId: string): Promise<FormState> {
  await requireAuth();
  const refused = await resetDemoData(clientId);
  if (refused) return { error: refused.error };
  refresh();
  return { ok: true };
}
