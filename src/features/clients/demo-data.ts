// Made-up content for the demo client. Pure. Nothing here is a real person, price or business.

const day = (from: Date, offset: number) => {
  const d = new Date(from);
  d.setUTCDate(d.getUTCDate() + offset);
  return d.toISOString().slice(0, 10);
};

export function demoContent(now = new Date()) {
  return {
    client: { name: "Demo Client", company: "Sample Studio (demo)", is_demo: true },
    login: { username: "demo", displayName: "Demo Client" },
    project: {
      name: "Sample website build",
      status: "active" as const,
      phase: "Design",
      next_step: "Review the homepage design and tell us what you think.",
      started_on: day(now, -21),
      target_date: day(now, 28),
    },
    milestones: [
      { title: "Discovery and plan", scope: "Goals, pages and a clear plan for the build.", amount_cents: 80000, status: "approved" as const, payment_status: "paid" as const, paid_on: day(now, -14), due_on: day(now, -14) },
      { title: "Design", scope: "Homepage and key pages designed for you to review.", amount_cents: 120000, status: "awaiting_approval" as const, payment_status: "invoiced" as const, paid_on: null, due_on: day(now, 5) },
      { title: "Build and launch", scope: "The site built, tested and live on your domain.", amount_cents: 100000, status: "planned" as const, payment_status: "unpaid" as const, paid_on: null, due_on: day(now, 28) },
    ],
    updates: [
      { body: "Discovery is done and the plan is agreed. Thank you for the quick answers.", daysAgo: 14 },
      { body: "The homepage design is ready for your review. Open Approvals to see it.", daysAgo: 1 },
    ],
    needs: [
      { title: "Your logo", details: "A PNG or SVG file if you have one.", status: "open" as const, due_on: day(now, 3) },
      { title: "Three photos of your work", details: "Any size is fine, we will resize them.", status: "done" as const, due_on: null },
    ],
    approvals: [
      { title: "Homepage design", details: "The layout and colours for your homepage.", link_url: null, decided: false },
      { title: "Project plan", details: "The pages and goals we agreed on.", link_url: null, decided: true },
    ],
  };
}
