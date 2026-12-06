"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { dbErrorMessage, crmDb } from "@/features/crm/db";
import * as p from "@/features/crm/parse";
import type { FormState } from "@/features/crm/types";
import { today } from "@/lib/dates";
import {
  MILESTONE_STATUSES,
  PAYMENT_STATUSES,
  PROJECT_STATUSES,
  paidOn,
  toCents,
} from "./projects";

// crmDb() checks the admin session on every call.

function fail(e: unknown, fd: FormData): FormState {
  if (e instanceof p.InputError) return { error: e.message, values: p.formValues(fd) };
  throw e;
}

function projectFields(fd: FormData) {
  return {
    name: p.required(fd, "name", "Project name", 200),
    status: p.oneOf(p.text(fd, "status"), PROJECT_STATUSES, "status") ?? "planning",
    phase: p.text(fd, "phase", 200),
    next_step: p.text(fd, "next_step", 1000),
    started_on: p.date(p.text(fd, "started_on"), "Start date"),
    target_date: p.date(p.text(fd, "target_date"), "Target date"),
  };
}

export async function createProject(clientId: string, _prev: FormState, fd: FormData): Promise<FormState> {
  const db = await crmDb();
  try {
    const { error } = await db.from("projects").insert({ ...projectFields(fd), client_id: clientId });
    if (error) {
      return { error: error.code === "23505" ? "This client already has a project." : dbErrorMessage(error), values: p.formValues(fd) };
    }
  } catch (e) {
    return fail(e, fd);
  }
  refresh();
  redirect(`/clients/${clientId}/project`);
}

export async function updateProject(projectId: string, _prev: FormState, fd: FormData): Promise<FormState> {
  const db = await crmDb();
  try {
    const { error } = await db.from("projects").update(projectFields(fd)).eq("id", projectId);
    if (error) return { error: dbErrorMessage(error), values: p.formValues(fd) };
  } catch (e) {
    return fail(e, fd);
  }
  refresh();
  return { ok: true };
}

function milestoneFields(fd: FormData) {
  const payment = p.oneOf(p.text(fd, "payment_status"), PAYMENT_STATUSES, "payment status") ?? "unpaid";
  const currency = (p.text(fd, "currency", 3) ?? "USD").toUpperCase();
  if (!/^[A-Z]{3}$/.test(currency)) throw new p.InputError("Currency is three letters, like USD.");
  return {
    title: p.required(fd, "title", "Title", 200),
    scope: p.text(fd, "scope", 5000),
    amount_cents: toCents(p.text(fd, "amount"), "Amount"),
    currency,
    status: p.oneOf(p.text(fd, "status"), MILESTONE_STATUSES, "status") ?? "planned",
    payment_status: payment,
    payment_url: p.url(p.text(fd, "payment_url", 2000), "Payment link"),
    due_on: p.date(p.text(fd, "due_on"), "Due date"),
    paid_on: paidOn(payment, p.date(p.text(fd, "paid_on"), "Paid date"), today()),
  };
}

/** `projectId` is checked against the milestone in the update, so another project's row can't be edited by id. */
export async function addMilestone(projectId: string, _prev: FormState, fd: FormData): Promise<FormState> {
  const db = await crmDb();
  try {
    const fields = milestoneFields(fd);
    const { data: last, error: readError } = await db
      .from("milestones")
      .select("position")
      .eq("project_id", projectId)
      .order("position", { ascending: false })
      .limit(1);
    if (readError) return { error: dbErrorMessage(readError), values: p.formValues(fd) };
    const position = last && last.length > 0 ? last[0].position + 1 : 0;
    const { error } = await db.from("milestones").insert({ ...fields, project_id: projectId, position });
    if (error) return { error: dbErrorMessage(error), values: p.formValues(fd) };
  } catch (e) {
    return fail(e, fd);
  }
  refresh();
  return { ok: true };
}

export async function updateMilestone(projectId: string, milestoneId: string, _prev: FormState, fd: FormData): Promise<FormState> {
  const db = await crmDb();
  try {
    const { error } = await db
      .from("milestones")
      .update(milestoneFields(fd))
      .eq("id", milestoneId)
      .eq("project_id", projectId);
    if (error) return { error: dbErrorMessage(error), values: p.formValues(fd) };
  } catch (e) {
    return fail(e, fd);
  }
  refresh();
  return { ok: true };
}

export async function deleteMilestone(projectId: string, milestoneId: string) {
  const db = await crmDb();
  const { error } = await db.from("milestones").delete().eq("id", milestoneId).eq("project_id", projectId);
  if (error) throw new Error(dbErrorMessage(error));
  refresh();
}

/** `orderedIds` is every milestone of the project in the new order. One database call, so it is one transaction. */
export async function reorderMilestones(projectId: string, orderedIds: string[]) {
  const db = await crmDb();
  const { error } = await db.rpc("reorder_milestones", { p_project_id: projectId, p_ids: orderedIds });
  if (error) throw new Error(dbErrorMessage(error));
  refresh();
}

/** Moves one milestone a place up (-1) or down (+1), reading the current order from the database. */
export async function moveMilestone(projectId: string, milestoneId: string, direction: -1 | 1) {
  const db = await crmDb();
  const { data, error } = await db.from("milestones").select("id").eq("project_id", projectId).order("position");
  if (error) throw new Error(dbErrorMessage(error));
  const ids = data.map((m) => m.id);
  const from = ids.indexOf(milestoneId);
  const to = from + direction;
  if (from === -1 || to < 0 || to >= ids.length) return;
  [ids[from], ids[to]] = [ids[to], ids[from]];
  await reorderMilestones(projectId, ids);
}

// Updates. `published_at` null is a draft; the client sees an update only once it is set.

function updateBody(fd: FormData) {
  return p.required(fd, "body", "The update", 5000);
}

/** The submit button's `intent` decides: "publish" posts it now, anything else saves a draft. */
export async function addUpdate(projectId: string, _prev: FormState, fd: FormData): Promise<FormState> {
  const db = await crmDb();
  try {
    const published_at = fd.get("intent") === "publish" ? new Date().toISOString() : null;
    const { error } = await db.from("updates").insert({ project_id: projectId, body: updateBody(fd), published_at });
    if (error) return { error: dbErrorMessage(error), values: p.formValues(fd) };
  } catch (e) {
    return fail(e, fd);
  }
  refresh();
  return { ok: true };
}

/** Edits the text only. A published update keeps its date and stays published. */
export async function updateUpdate(projectId: string, updateId: string, _prev: FormState, fd: FormData): Promise<FormState> {
  const db = await crmDb();
  try {
    const { error } = await db
      .from("updates")
      .update({ body: updateBody(fd) })
      .eq("id", updateId)
      .eq("project_id", projectId);
    if (error) return { error: dbErrorMessage(error), values: p.formValues(fd) };
  } catch (e) {
    return fail(e, fd);
  }
  refresh();
  return { ok: true };
}

/** Publishing (again) stamps the current time, so a re-published update moves to the top of the client's list. */
export async function publishUpdate(projectId: string, updateId: string) {
  const db = await crmDb();
  const { error } = await db
    .from("updates")
    .update({ published_at: new Date().toISOString() })
    .eq("id", updateId)
    .eq("project_id", projectId);
  if (error) throw new Error(dbErrorMessage(error));
  refresh();
}

export async function unpublishUpdate(projectId: string, updateId: string) {
  const db = await crmDb();
  const { error } = await db.from("updates").update({ published_at: null }).eq("id", updateId).eq("project_id", projectId);
  if (error) throw new Error(dbErrorMessage(error));
  refresh();
}

export async function deleteUpdate(projectId: string, updateId: string) {
  const db = await crmDb();
  const { error } = await db.from("updates").delete().eq("id", updateId).eq("project_id", projectId);
  if (error) throw new Error(dbErrorMessage(error));
  refresh();
}
