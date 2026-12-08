import assert from "node:assert/strict";
import { test } from "node:test";
import type { PortalSession } from "./guard";
import type { ProjectReader } from "./project-reader";
import type { MilestoneRow, ProjectRow, UpdateRow } from "./project-shapes";
import { getMilestones, getProject, getUpdates, listProjects } from "./projects";

const A = "aaaaaaaa-0000-4000-8000-000000000001";
const B = "bbbbbbbb-0000-4000-8000-000000000002";
const stamps = { created_at: "", updated_at: "" };

const project = (id: string, client_id: string): ProjectRow => ({
  ...stamps, id, client_id, name: `P-${id.slice(0, 1)}`, status: "active",
  phase: "Build", next_step: "Review", started_on: "2026-12-01", target_date: null,
});
const milestone = (n: number, status: MilestoneRow["status"], project_id = A): MilestoneRow => ({
  ...stamps, id: `m${n}`, project_id, position: n, title: `M${n}`, scope: null, amount_cents: 1000 * n,
  currency: "USD", status, payment_status: "unpaid", payment_url: null, due_on: null, paid_on: null,
});
const update = (id: string, published_at: string | null, project_id = A): UpdateRow => ({
  ...stamps, id, project_id, body: id, published_at,
});

const projects = [project(A, "c1"), project(B, "c2")];
const milestones = [milestone(2, "planned"), milestone(1, "approved"), milestone(1, "in_progress", B)];
const updates = [update("old", "2026-12-01T00:00:00Z"), update("new", "2026-12-03T00:00:00Z"), update("draft", null)];

const reader: ProjectReader = {
  async projectForClient(clientId, id) {
    return projects.find((p) => p.client_id === clientId && (!id || p.id === id)) ?? null;
  },
  async milestones(projectId) {
    return milestones.filter((m) => m.project_id === projectId).sort((a, b) => a.position - b.position);
  },
  async publishedUpdates(projectId, limit) {
    const rows = updates
      .filter((u) => u.project_id === projectId && u.published_at)
      .sort((a, b) => b.published_at!.localeCompare(a.published_at!));
    return limit ? rows.slice(0, limit) : rows;
  },
};

const session = (clientId: string): PortalSession => ({
  sessionId: "s", user: { id: "u", username: "u", displayName: "U", mustChangePasscode: false },
  client: { id: clientId, name: "N", company: null, isDemo: false },
});

test("list shows only the client's own project", async () => {
  assert.deepEqual(await (await listProjects(session("c1"), reader)).json(), { projects: [{ id: A, name: "P-a", status: "active" }] });
  assert.deepEqual(await (await listProjects(session("c3"), reader)).json(), { projects: [] });
});

test("project detail: current milestone is the first not approved, latest update is published only", async () => {
  const body = await (await getProject(session("c1"), A, reader, { openCounts: async () => ({ pendingApprovals: 2, openNeeds: 3 }) })).json();
  assert.equal(body.project.nextStep, "Review");
  assert.equal(body.currentMilestone.title, "M2");
  assert.equal(body.latestUpdate.id, "new");
  assert.deepEqual(body.counts, { pendingApprovals: 2, openNeeds: 3 });
});

test("another client's project, a missing id and a malformed id are all 404", async () => {
  for (const fn of [getProject, getMilestones, getUpdates]) {
    for (const id of [B, "cccccccc-0000-4000-8000-000000000009", "not-an-id"]) {
      const res = await fn(session("c1"), id, reader);
      assert.equal(res.status, 404);
      assert.equal((await res.json()).error.code, "not_found");
    }
  }
});

test("milestones come in order with money in cents", async () => {
  const { milestones: list } = await (await getMilestones(session("c1"), A, reader)).json();
  assert.deepEqual(list.map((m: { position: number }) => m.position), [1, 2]);
  assert.equal(list[1].amountCents, 2000);
  assert.equal(list[1].paymentStatus, "unpaid");
});

test("updates: published only, newest first", async () => {
  const { updates: list } = await (await getUpdates(session("c1"), A, reader)).json();
  assert.deepEqual(list.map((u: { id: string }) => u.id), ["new", "old"]);
});

test("a project with nothing in it answers empty, not an error", async () => {
  const empty: ProjectReader = { ...reader, milestones: async () => [], publishedUpdates: async () => [] };
  const body = await (await getProject(session("c1"), A, empty, { openCounts: async () => ({ pendingApprovals: 0, openNeeds: 0 }) })).json();
  assert.equal(body.currentMilestone, null);
  assert.equal(body.latestUpdate, null);
});
