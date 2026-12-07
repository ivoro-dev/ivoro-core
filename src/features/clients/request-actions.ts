"use server";

import { refresh } from "next/cache";
import { dbErrorMessage, crmDb } from "@/features/crm/db";
import * as p from "@/features/crm/parse";
import type { FormState } from "@/features/crm/types";

// Needs and approvals on a project. crmDb() checks the admin session on every call, and every write is scoped
// to the project id so another project's row can't be touched by id.

function fail(e: unknown, fd: FormData): FormState {
  if (e instanceof p.InputError) return { error: e.message, values: p.formValues(fd) };
  throw e;
}

function needFields(fd: FormData) {
  return {
    title: p.required(fd, "title", "Title", 200),
    details: p.text(fd, "details", 5000),
    due_on: p.date(p.text(fd, "due_on"), "Due date"),
  };
}

export async function addNeed(projectId: string, _prev: FormState, fd: FormData): Promise<FormState> {
  const db = await crmDb();
  try {
    const { error } = await db.from("needs").insert({ ...needFields(fd), project_id: projectId });
    if (error) return { error: dbErrorMessage(error), values: p.formValues(fd) };
  } catch (e) {
    return fail(e, fd);
  }
  refresh();
  return { ok: true };
}

export async function updateNeed(projectId: string, needId: string, _prev: FormState, fd: FormData): Promise<FormState> {
  const db = await crmDb();
  try {
    const { error } = await db.from("needs").update(needFields(fd)).eq("id", needId).eq("project_id", projectId);
    if (error) return { error: dbErrorMessage(error), values: p.formValues(fd) };
  } catch (e) {
    return fail(e, fd);
  }
  refresh();
  return { ok: true };
}

/** Done means Ivoro has what it asked for. Reopening puts it back to open (the client can mark it sent again). */
export async function setNeedDone(projectId: string, needId: string, done: boolean) {
  const db = await crmDb();
  const { error } = await db
    .from("needs")
    .update({ status: done ? "done" : "open" })
    .eq("id", needId)
    .eq("project_id", projectId);
  if (error) throw new Error(dbErrorMessage(error));
  refresh();
}

export async function deleteNeed(projectId: string, needId: string) {
  const db = await crmDb();
  const { error } = await db.from("needs").delete().eq("id", needId).eq("project_id", projectId);
  if (error) throw new Error(dbErrorMessage(error));
  refresh();
}

/** The database does not check that the milestone belongs to this project, so this does. */
async function approvalFields(projectId: string, fd: FormData) {
  const db = await crmDb();
  const milestoneId = p.uuid(p.text(fd, "milestone_id"));
  if (milestoneId) {
    const { data, error } = await db
      .from("milestones")
      .select("id")
      .eq("id", milestoneId)
      .eq("project_id", projectId)
      .maybeSingle();
    if (error) throw new Error(dbErrorMessage(error));
    if (!data) throw new p.InputError("Pick a milestone of this project.");
  }
  return {
    title: p.required(fd, "title", "Title", 200),
    details: p.text(fd, "details", 5000),
    link_url: p.url(p.text(fd, "link_url", 2000), "Link"),
    milestone_id: milestoneId,
  };
}

export async function addApproval(projectId: string, _prev: FormState, fd: FormData): Promise<FormState> {
  const db = await crmDb();
  try {
    const { error } = await db.from("approvals").insert({ ...(await approvalFields(projectId, fd)), project_id: projectId });
    if (error) return { error: dbErrorMessage(error), values: p.formValues(fd) };
  } catch (e) {
    return fail(e, fd);
  }
  refresh();
  return { ok: true };
}

/** Only a pending approval can be edited: once the client decided, what they decided on must not change. */
export async function updateApproval(projectId: string, approvalId: string, _prev: FormState, fd: FormData): Promise<FormState> {
  const db = await crmDb();
  try {
    const { data, error } = await db
      .from("approvals")
      .update(await approvalFields(projectId, fd))
      .eq("id", approvalId)
      .eq("project_id", projectId)
      .eq("status", "pending")
      .select("id");
    if (error) return { error: dbErrorMessage(error), values: p.formValues(fd) };
    if (data.length === 0) return { error: "This approval was already decided, so it can't be edited.", values: p.formValues(fd) };
  } catch (e) {
    return fail(e, fd);
  }
  refresh();
  return { ok: true };
}

export async function deleteApproval(projectId: string, approvalId: string) {
  const db = await crmDb();
  const { error } = await db.from("approvals").delete().eq("id", approvalId).eq("project_id", projectId);
  if (error) throw new Error(dbErrorMessage(error));
  refresh();
}
