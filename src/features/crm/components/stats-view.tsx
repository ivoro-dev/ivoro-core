import { cn } from "@/lib/utils";
import { LEAD_SOURCES } from "../constants";
import type { Rate, StatsRange, StatsResult } from "../stats";

/*
  Overview design rules:
  - Visuals first, words only where a visual can't say it. No cards, no paragraphs.
  - The shapes: funnel ribbon, donut, rings, sparkline, dot chart. Nothing else.
  - Gold is only the funnel, replies and the single best ring. Ivory is everything else.
    Red/green only on change arrows.
  - Big type is extra-light, reading type is medium. Manrope only.
  - Every ring shows its counts. Rings with fewer than 3 contacted leads fade.
*/

const pct = (r: number | null) => (r === null ? "—" : `${Math.round(r * 100)}%`);

function money(value: number, currency: string) {
  try {
    return new Intl.NumberFormat("en-US", { style: "currency", currency, maximumFractionDigits: 0 }).format(value);
  } catch {
    return `${currency} ${Math.round(value)}`;
  }
}

export const RANGES: { value: StatsRange; param: string; label: string; before: string | null }[] = [
  { value: 30, param: "30", label: "30 days", before: "the 30 days before" },
  { value: 90, param: "90", label: "90 days", before: "the 90 days before" },
  { value: null, param: "all", label: "All time", before: null },
];

function Delta({ diff, unit, label }: { diff: number | null; unit: string; label: string | null }) {
  if (diff === null || !label) return null;
  if (diff === 0) return <span className="text-sm text-muted">level</span>;
  const up = diff > 0;
  return (
    <span className={cn("inline-flex items-center gap-1.5 text-sm font-medium tabular-nums", up ? "text-success" : "text-danger")}>
      <svg viewBox="0 0 12 12" aria-hidden="true" className={cn("size-2.5", !up && "rotate-180")} fill="currentColor">
        <path d="M6 2 11 10H1z" />
      </svg>
      {Math.abs(diff)}
      {unit}
      <span className="sr-only"> {up ? "up" : "down"} on {label}</span>
    </span>
  );
}

/** The funnel as one ribbon that narrows as leads drop away. */
function Ribbon({ counts }: { counts: number[] }) {
  const W = 1000;
  const H = 240;
  const cy = H / 2;
  const n = counts.length;
  const top = Math.max(1, counts[0]);
  const xs = counts.map((_, i) => ((i + 0.5) / n) * W);
  const hs = counts.map((c) => Math.max(1.25, (c / top) * (H / 2 - 4)));
  const pts = [{ x: 0, h: hs[0] }, ...xs.map((x, i) => ({ x, h: hs[i] })), { x: W, h: hs[n - 1] }];

  // Flat tangents between points, so the ribbon never overshoots.
  let d = `M ${pts[0].x} ${cy - pts[0].h}`;
  for (let i = 1; i < pts.length; i++) {
    const m = (pts[i - 1].x + pts[i].x) / 2;
    d += ` C ${m} ${cy - pts[i - 1].h} ${m} ${cy - pts[i].h} ${pts[i].x} ${cy - pts[i].h}`;
  }
  d += ` L ${pts[pts.length - 1].x} ${cy + pts[pts.length - 1].h}`;
  for (let i = pts.length - 2; i >= 0; i--) {
    const m = (pts[i + 1].x + pts[i].x) / 2;
    d += ` C ${m} ${cy + pts[i + 1].h} ${m} ${cy + pts[i].h} ${pts[i].x} ${cy + pts[i].h}`;
  }

  return (
    <div className="animate-reveal">
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden="true" className="h-44 w-full sm:h-64">
        {xs.map((x) => (
          <line key={x} x1={x} x2={x} y1={0} y2={H} stroke="var(--border)" strokeWidth="1" strokeDasharray="2 5" vectorEffect="non-scaling-stroke" />
        ))}
        <path d={d} fill="var(--accent)" />
      </svg>
    </div>
  );
}

/** A thin ring that fills to a share. Percentage inside, counts below. */
function Ring({
  value,
  label,
  sub,
  size = 88,
  highlight,
  faded,
}: {
  value: number | null;
  label?: string;
  sub?: string;
  size?: number;
  highlight?: boolean;
  faded?: boolean;
}) {
  return (
    <div className={cn("flex min-w-0 flex-col items-center gap-2 text-center", faded && "opacity-40")}>
      <div className="relative" style={{ width: size, height: size }}>
        <svg viewBox="0 0 100 100" className="size-full -rotate-90" aria-hidden="true">
          <circle cx="50" cy="50" r="44" fill="none" stroke="var(--border)" strokeWidth="5" />
          {value !== null && value > 0 && (
            <circle
              cx="50"
              cy="50"
              r="44"
              fill="none"
              stroke={highlight ? "var(--accent)" : "var(--foreground)"}
              strokeWidth="5"
              strokeLinecap="round"
              pathLength={100}
              strokeDasharray={`${Math.max(1.5, value * 100)} 100`}
            />
          )}
        </svg>
        <span className="absolute inset-0 grid place-items-center font-extralight tracking-[-0.03em] text-foreground tabular-nums" style={{ fontSize: size * 0.3 }}>
          {pct(value)}
        </span>
      </div>
      {label && <span className="max-w-full truncate text-[13px] font-medium text-foreground">{label}</span>}
      {sub && <span className="-mt-1.5 text-xs text-muted tabular-nums">{sub}</span>}
    </div>
  );
}

function rings<T extends Rate & { key: string }>(rows: T[], label: (r: T) => string) {
  return rows.map((r, i) => (
    <Ring
      key={r.key}
      value={r.rate}
      label={label(r)}
      sub={`${r.num}/${r.den}`}
      highlight={i === 0 && r.den >= 3 && (r.rate ?? 0) > 0}
      faded={r.den < 3}
    />
  ));
}

/** Category colour by position. Past six, the same colours come back softer. */
const catColor = (i: number) => ({ background: `var(--chart-${(i % 6) + 1})`, opacity: i < 6 ? 1 : 0.55 });
const catStroke = (i: number) => ({ stroke: `var(--chart-${(i % 6) + 1})`, strokeOpacity: i < 6 ? 1 : 0.55 });

/** Thin donut of where every lead sits. Each stage keeps its own colour, total in the middle. */
function Donut({ stages, total }: { stages: StatsResult["stages"]; total: number }) {
  const live = stages.map((s, idx) => ({ ...s, idx })).filter((s) => s.count > 0);
  const GAP = live.length > 1 ? 1.2 : 0;
  const starts = live.map((_, i) => live.slice(0, i).reduce((n, s) => n + s.share * 100, 0));
  return (
    <div className="flex flex-col items-center gap-8 sm:flex-row sm:items-center sm:gap-10">
      <div className="relative size-52 shrink-0">
        <svg viewBox="0 0 100 100" className="size-full -rotate-90" role="img" aria-label={`${total} leads by stage`}>
          <circle cx="50" cy="50" r="42" fill="none" stroke="var(--border)" strokeWidth="9" />
          {live.map((s, i) => (
            <circle
              key={s.id}
              cx="50"
              cy="50"
              r="42"
              fill="none"
              {...catStroke(s.idx)}
              strokeWidth="9"
              pathLength={100}
              strokeDasharray={`${Math.max(0.5, s.share * 100 - GAP)} 100`}
              strokeDashoffset={-starts[i]}
            />
          ))}
        </svg>
        <span className="absolute inset-0 grid place-items-center text-[3rem] leading-none font-extralight tracking-[-0.04em] text-foreground tabular-nums">{total}</span>
      </div>
      <ul className="flex w-full min-w-0 flex-col gap-2.5 sm:w-auto sm:flex-1">
        {live.map((s) => (
          <li key={s.id} className="flex items-center gap-3 text-sm">
            <span aria-hidden="true" className="size-2.5 shrink-0 rounded-full" style={catColor(s.idx)} />
            <span className="min-w-0 flex-1 truncate text-foreground">{s.label}</span>
            <span className="text-foreground tabular-nums">{s.count}</span>
            <span className="w-9 text-right text-xs text-muted tabular-nums">{pct(s.share)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** One bar split into coloured segments, with the count for each underneath. */
function Segmented({ items, total, name }: { items: { key: string; label: string; count: number }[]; total: number; name: string }) {
  return (
    <div>
      <div className="flex h-3.5 gap-[3px]" role="img" aria-label={`${total} leads by ${name}`}>
        {items.map((it, i) => (
          <span key={it.key} title={`${it.label}: ${it.count}`} className="min-w-1.5 rounded-full" style={{ flex: `${it.count} 1 0`, ...catColor(i) }} />
        ))}
      </div>
      <ul className="mt-5 grid gap-x-8 gap-y-2.5 sm:grid-cols-2">
        {items.map((it, i) => (
          <li key={it.key} className="flex items-center gap-3 text-sm">
            <span aria-hidden="true" className="size-2.5 shrink-0 rounded-full" style={catColor(i)} />
            <span className="min-w-0 flex-1 truncate text-foreground">{it.label}</span>
            <span className="text-foreground tabular-nums">{it.count}</span>
            <span className="w-9 text-right text-xs text-muted tabular-nums">{pct(total ? it.count / total : 0)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Sparkline({ values }: { values: number[] }) {
  const W = 300;
  const H = 64;
  const max = Math.max(1, ...values);
  const x = (i: number) => (i / (values.length - 1)) * W;
  const y = (v: number) => H - 3 - (v / max) * (H - 9);
  let line = `M ${x(0)} ${y(values[0])}`;
  for (let i = 1; i < values.length; i++) {
    const m = (x(i - 1) + x(i)) / 2;
    line += ` C ${m} ${y(values[i - 1])} ${m} ${y(values[i])} ${x(i)} ${y(values[i])}`;
  }
  return (
    <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden="true" className="h-16 w-full">
      <path d={`${line} L ${W} ${H} L 0 ${H} Z`} fill="var(--foreground)" fillOpacity="0.07" />
      <path d={line} fill="none" stroke="var(--foreground)" strokeOpacity="0.85" strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

function Block({ title, children, className, aside }: { title: string; children: React.ReactNode; className?: string; aside?: React.ReactNode }) {
  return (
    <section className={cn("min-w-0 border-t border-border pt-5", className)}>
      <div className="mb-6 flex items-center justify-between gap-4">
        <h2 className="text-sm font-medium text-muted">{title}</h2>
        {aside}
      </div>
      {children}
    </section>
  );
}

const BAR_AREA = 150;

/** Plain grouped columns: ivory = messages sent, gold = replies, the number sits on top of each bar. */
function DayChart({ days }: { days: StatsResult["activity"] }) {
  const max = Math.max(1, ...days.flatMap((d) => [d.sent, d.replies]));
  const bar = (n: number, color: string) => (
    <div className="flex min-w-0 flex-1 flex-col items-center justify-end" style={{ height: BAR_AREA }}>
      <span className={cn("mb-1 text-[10px] leading-none text-foreground tabular-nums sm:text-xs", n === 0 && "invisible")}>{n}</span>
      <span className="w-full max-w-5 rounded-t-[4px]" style={{ height: n ? Math.max(3, (n / max) * (BAR_AREA - 18)) : 0, background: color }} />
    </div>
  );
  const names = new Intl.DateTimeFormat("en-GB", { weekday: "short", timeZone: "UTC" });
  return (
    <div>
      <div className="flex gap-1.5 border-b border-border sm:gap-3">
        {days.map((d) => (
          <div key={d.day} className="flex min-w-0 flex-1 items-end gap-0.5 sm:gap-1" title={`${d.sent} sent, ${d.replies} replies`}>
            {bar(d.sent, "color-mix(in srgb, var(--foreground) 70%, transparent)")}
            {bar(d.replies, "var(--accent)")}
          </div>
        ))}
      </div>
      <div className="mt-2 flex gap-1.5 sm:gap-3">
        {days.map((d, i) => (
          <div key={d.day} className="min-w-0 flex-1 text-center leading-tight">
            <span className="hidden text-[11px] text-muted sm:block">{i === days.length - 1 ? "Today" : names.format(new Date(`${d.day}T00:00:00Z`))}</span>
            <span className={cn("block text-[11px] tabular-nums sm:text-xs", i === days.length - 1 ? "font-semibold text-foreground" : "text-muted")}>{Number(d.day.slice(8))}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function StatsView({ stats }: { stats: StatsResult }) {
  const range = RANGES.find((r) => r.value === stats.range)!;
  const { replyRate: rr } = stats;
  const replyDiff = rr.rate !== null && rr.previous !== null ? Math.round((rr.rate - rr.previous) * 100) : null;
  const leadDiff = stats.leadsAdded.previous === null ? null : stats.leadsAdded.count - stats.leadsAdded.previous;
  const lead = stats.pipeline[0];

  const total14 = stats.activity.reduce((n, d) => ({ sent: n.sent + d.sent, replies: n.replies + d.replies }), { sent: 0, replies: 0 });
  return (
    <div className="flex flex-col gap-14 sm:gap-20">
      <section aria-labelledby="overview-answer">
        <h1 id="overview-answer" className="text-[clamp(3rem,9vw,6.5rem)] leading-[0.95] font-extralight tracking-[-0.05em] text-foreground">
          {rr.den ? `${pct(rr.rate)} replied` : "No replies yet"}
        </h1>
        <div className="mt-4 flex items-center gap-5 text-sm text-muted tabular-nums">
          {rr.den > 0 && (
            <span>
              {rr.num} of {rr.den}
            </span>
          )}
          <Delta diff={replyDiff} unit=" pts" label={range.before} />
        </div>

        <div className="mt-10 sm:mt-14">
          <Ribbon counts={stats.funnel.map((s) => s.count)} />
          <ol className="mt-5 grid grid-cols-6">
            {stats.funnel.map((s, i) => {
              const prev = i === 0 ? null : stats.funnel[i - 1].count;
              return (
                <li key={s.key} className="min-w-0 text-center">
                  <span className="block truncate text-[11px] font-medium text-muted sm:text-sm">{s.label}</span>
                  <span className="mt-1 block text-2xl leading-none font-extralight tracking-[-0.03em] text-foreground tabular-nums sm:text-[2.5rem]">{s.count}</span>
                  <span className="mt-1.5 block h-4 text-[11px] text-muted tabular-nums sm:text-xs">
                    {prev === null ? "" : prev ? pct(s.count / prev) : "—"}
                    {prev !== null && <span className="sr-only"> of the step before</span>}
                  </span>
                </li>
              );
            })}
          </ol>
        </div>
      </section>

      <div className="grid gap-x-12 gap-y-12 md:grid-cols-3">
        <Block title="New leads" aside={<Delta diff={leadDiff} unit="" label={range.before} />}>
          <p className="mb-4 text-[2.5rem] leading-none font-extralight tracking-[-0.04em] text-foreground tabular-nums">{stats.leadsAdded.count}</p>
          <Sparkline values={stats.leadsPerDay.map((d) => d.count)} />
        </Block>
        <Block title="Reply to call">
          <Ring value={stats.callRate.rate} size={96} sub={stats.callRate.den ? `${stats.callRate.num}/${stats.callRate.den}` : undefined} />
        </Block>
        <Block title="Open deals">
          <p className="text-[2.5rem] leading-none font-extralight tracking-[-0.04em] text-foreground tabular-nums">{lead ? money(lead.value, lead.currency) : "None"}</p>
          {lead && (
            <p className="mt-3 text-sm text-muted tabular-nums">
              {lead.count} {lead.count === 1 ? "deal" : "deals"}
              {stats.pipeline.slice(1).map((p) => ` + ${money(p.value, p.currency)}`)}
            </p>
          )}
        </Block>
      </div>

      <div className="grid gap-x-12 gap-y-12 lg:grid-cols-2">
        <Block title="Leads by stage">
          <Donut stages={stats.stages} total={stats.totalLeads} />
        </Block>
        <div className="flex flex-col gap-12">
          <Block title="Leads by channel">
            <Segmented
              name="channel"
              total={stats.totalLeads}
              items={stats.segments.source.map((x) => ({ ...x, label: LEAD_SOURCES[x.key as keyof typeof LEAD_SOURCES] ?? x.key }))}
            />
          </Block>
          <Block title="Leads by industry">
            <Segmented name="industry" total={stats.totalLeads} items={stats.segments.industry} />
          </Block>
        </div>
      </div>

      <div className="grid gap-x-12 gap-y-12 lg:grid-cols-2">
        <Block title="Replies by channel">
          {stats.bySource.length ? (
            <div className="grid grid-cols-[repeat(auto-fill,minmax(5.5rem,1fr))] gap-6">
              {rings(stats.bySource, (r) => LEAD_SOURCES[r.key as keyof typeof LEAD_SOURCES] ?? r.key)}
            </div>
          ) : (
            <p className="text-sm text-muted">No leads yet.</p>
          )}
        </Block>
        <Block title="Replies by industry">
          {stats.byIndustry.length ? (
            <div className="grid grid-cols-[repeat(auto-fill,minmax(5.5rem,1fr))] gap-6">{rings(stats.byIndustry, (r) => r.label)}</div>
          ) : (
            <p className="text-sm text-muted">Add an industry to a lead.</p>
          )}
        </Block>
      </div>

      <Block
        title="Last 14 days"
        aside={
          <span className="flex items-center gap-4 text-xs text-muted">
            <span className="inline-flex items-center gap-1.5">
              <span className="size-2 rounded-full bg-foreground/70" />
              Messages sent ({total14.sent})
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="size-2 rounded-full bg-accent" />
              Replies ({total14.replies})
            </span>
          </span>
        }
      >
        <DayChart days={stats.activity} />
      </Block>
    </div>
  );
}
