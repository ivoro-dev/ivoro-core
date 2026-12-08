import assert from "node:assert/strict";
import { test } from "node:test";
import { computeStats, type StatsInput } from "./stats";

const stage = (id: string, label: string, extra: Record<string, unknown> = {}) =>
  ({ id, list: "stage", label, position: 0, archived: false, is_closed: false, needs_quiet_reason: false, is_start: false, created_at: "", ...extra }) as StatsInput["stages"][number];

const TODAY = "2026-12-08";
const at = (day: string) => `${day}T10:00:00Z`;

function base(over: Partial<StatsInput> = {}): StatsInput {
  return {
    leads: [],
    activities: [],
    deals: [],
    stages: [stage("s1", "New"), stage("s2", "Won", { is_closed: true }), stage("s3", "Gone quiet", { needs_quiet_reason: true })],
    industries: [{ id: "i1", list: "industry", label: "Trainer", position: 0, archived: false, is_closed: false, needs_quiet_reason: false, is_start: false, created_at: "" }],
    today: TODAY,
    toDay: (iso) => iso.slice(0, 10),
    range: 30,
    ...over,
  };
}

const lead = (id: string, created: string, extra = {}) => ({
  id,
  created_at: at(created),
  source: "linkedin" as const,
  industry_id: null,
  stage_id: "s1",
  ...extra,
});

test("a lead counts for every step up to the highest one its history proves", () => {
  const r = computeStats(
    base({
      leads: [lead("a", "2026-12-01"), lead("b", "2026-12-01"), lead("c", "2026-12-01")],
      activities: [
        { lead_id: "a", type: "message_sent", occurred_at: at("2026-12-02") },
        // b has a call logged but no reply or message: still counts as contacted and replied.
        { lead_id: "b", type: "call", occurred_at: at("2026-12-03") },
      ],
    }),
  );
  assert.deepEqual(
    r.funnel.map((s) => s.count),
    [3, 2, 1, 1, 0, 0],
  );
  assert.equal(r.replyRate.num, 1);
  assert.equal(r.replyRate.den, 2);
  assert.equal(r.replyRate.rate, 0.5);
  assert.equal(r.callRate.rate, 1);
});

test("a won deal puts the lead at the last step; an open deal at proposal", () => {
  const r = computeStats(
    base({
      leads: [lead("a", "2026-12-01"), lead("b", "2026-12-01")],
      deals: [
        { lead_id: "a", status: "won", value: 1000, currency: "USD" },
        { lead_id: "b", status: "open", value: 500, currency: "USD" },
      ],
    }),
  );
  assert.deepEqual(r.funnel.map((s) => s.count), [2, 2, 2, 2, 2, 1]);
  assert.deepEqual(r.pipeline, [{ currency: "USD", value: 500, count: 1 }]);
});

test("pipeline value is kept per currency", () => {
  const r = computeStats(
    base({
      leads: [lead("a", "2026-12-01")],
      deals: [
        { lead_id: "a", status: "open", value: 100, currency: "USD" },
        { lead_id: "a", status: "open", value: 900, currency: "PKR" },
      ],
    }),
  );
  assert.deepEqual(r.pipeline.map((p) => p.currency), ["PKR", "USD"]);
});

test("range filters by created day and compares with the window before it", () => {
  const r = computeStats(
    base({
      leads: [lead("new", "2026-12-05"), lead("prev1", "2026-10-20"), lead("prev2", "2026-10-21"), lead("old", "2026-01-01")],
      activities: [
        { lead_id: "new", type: "message_sent", occurred_at: at("2026-12-06") },
        { lead_id: "prev1", type: "message_sent", occurred_at: at("2026-10-22") },
        { lead_id: "prev1", type: "reply_received", occurred_at: at("2026-10-23") },
        { lead_id: "prev2", type: "message_sent", occurred_at: at("2026-10-22") },
      ],
    }),
  );
  assert.equal(r.leadsAdded.count, 1);
  assert.equal(r.leadsAdded.previous, 2);
  assert.equal(r.replyRate.rate, 0);
  assert.equal(r.replyRate.previous, 0.5);
  // The stage split ignores the range.
  assert.equal(r.totalLeads, 4);
  assert.equal(r.stages.find((s) => s.id === "s1")?.count, 4);
});

test("all time has no previous window; no contacted leads means no rate, not zero", () => {
  const r = computeStats(base({ range: null, leads: [lead("a", "2026-01-01")] }));
  assert.equal(r.leadsAdded.previous, null);
  assert.equal(r.replyRate.rate, null);
  assert.equal(r.replyRate.previous, null);
});

test("stage kinds come from flags, and an unused archived stage is hidden", () => {
  const r = computeStats(
    base({
      stages: [stage("s1", "New"), stage("s2", "Won", { is_closed: true }), stage("s3", "Gone quiet", { needs_quiet_reason: true }), stage("s4", "Old", { archived: true })],
      leads: [lead("a", "2026-12-01", { stage_id: "s3" })],
    }),
  );
  assert.deepEqual(r.stages.map((s) => [s.id, s.kind]), [["s1", "open"], ["s2", "closed"], ["s3", "quiet"]]);
  assert.equal(r.stages[2].share, 1);
});

test("by source and industry rank by reply rate; activity covers 14 days", () => {
  const r = computeStats(
    base({
      leads: [
        lead("a", "2026-12-01", { source: "linkedin", industry_id: "i1" }),
        lead("b", "2026-12-01", { source: "instagram" }),
      ],
      activities: [
        { lead_id: "a", type: "message_sent", occurred_at: at("2026-12-02") },
        { lead_id: "a", type: "reply_received", occurred_at: at("2026-12-08") },
        { lead_id: "b", type: "message_sent", occurred_at: at("2026-12-08") },
        { lead_id: "b", type: "message_sent", occurred_at: at("2026-11-01") }, // outside 14 days
      ],
    }),
  );
  assert.deepEqual(r.bySource.map((s) => s.key), ["linkedin", "instagram"]);
  assert.equal(r.byIndustry.length, 1);
  assert.equal(r.byIndustry[0].label, "Trainer");
  assert.equal(r.activity.length, 14);
  assert.equal(r.activity[13].day, TODAY);
  assert.equal(r.activity[13].sent, 1);
  assert.equal(r.activity[13].replies, 1);
  assert.equal(r.activity.reduce((n, d) => n + d.sent, 0), 2);
});

test("leads per day covers the last 30 days and counts leads by created day", () => {
  const r = computeStats(base({ leads: [lead("a", "2026-12-08"), lead("b", "2026-12-08"), lead("c", "2026-11-20"), lead("d", "2026-01-01")] }));
  assert.equal(r.leadsPerDay.length, 30);
  assert.equal(r.leadsPerDay[29].day, TODAY);
  assert.equal(r.leadsPerDay[29].count, 2);
  assert.equal(r.leadsPerDay.find((d) => d.day === "2026-11-20")?.count, 1);
  assert.equal(r.leadsPerDay.reduce((n, d) => n + d.count, 0), 3);
});

test("segments count every lead by source and industry, with unset industries kept", () => {
  const r = computeStats(
    base({
      leads: [
        lead("a", "2026-01-01", { industry_id: "i1" }),
        lead("b", "2026-01-01", { industry_id: "i1", source: "instagram" }),
        lead("c", "2026-01-01"),
      ],
    }),
  );
  assert.deepEqual(r.segments.source, [{ key: "linkedin", count: 2 }, { key: "instagram", count: 1 }]);
  assert.deepEqual(r.segments.industry.map((x) => [x.label, x.count]), [["Trainer", 2], ["Not set", 1]]);
});
