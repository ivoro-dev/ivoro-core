import Link from "next/link";
import { Monogram } from "@/components/brand/monogram";
import { buttonClass } from "@/components/ui/form";
import { ADDED_BY } from "@/features/crm/added-by";
import { LeadTable } from "@/features/crm/components/lead-table";
import { PersonView } from "@/features/crm/components/person-view";
import { firstName } from "@/features/crm/first-name";
import { getOptions, getTodayLeads } from "@/features/crm/queries";
import type { AddedBy } from "@/lib/supabase/database.types";
import type { LeadOverview, OptionsByList } from "@/features/crm/types";
import { currentHour, daysFromToday } from "@/lib/dates";

export const metadata = { title: "CRM: Today" };

function greeting(hour: number) {
  if (hour < 5) return "Working late";
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

export default async function Page() {
  const [leads, options] = await Promise.all([getTodayLeads(), getOptions()]);
  const view = (person: AddedBy) => (
    <Today person={ADDED_BY[person]} leads={leads.filter((l) => l.added_by === person)} options={options} />
  );
  return <PersonView views={{ danish: view("danish"), uswa: view("uswa") }} />;
}

function Today({ person, leads, options }: { person: string; leads: LeadOverview[]; options: OptionsByList }) {
  const late = leads.filter((l) => l.next_follow_up && daysFromToday(l.next_follow_up) < 0).length;
  const first = leads[0] && firstName(leads[0].name);

  const summary = !leads.length
    ? "Nobody is waiting on you today. A good moment to capture someone new."
    : leads.length === 1
      ? `One person is waiting on you today: ${first}.`
      : `${leads.length} people are waiting on you today. Start with ${first}.`;

  return (
    <>
      {/* The one glow on this screen sits behind the greeting. */}
      <section className="relative mb-10 overflow-hidden rounded-3xl border border-border bg-surface px-6 py-8 sm:px-10 sm:py-10">
        <div aria-hidden="true" className="pointer-events-none absolute -top-24 -right-16 size-80 rounded-full bg-glow blur-3xl" />
        <Monogram className="pointer-events-none absolute -right-6 -bottom-10 h-48 w-48 text-foreground/[0.035] sm:h-56 sm:w-56" />
        <div className="relative max-w-xl">
          <p className="text-sm font-medium text-muted">
            {greeting(currentHour())}, {person}.
          </p>
          <h1 className="mt-3 text-[1.75rem] leading-[1.15] font-semibold tracking-[-0.025em] sm:text-[2.25rem]">{summary}</h1>
          {late > 0 && (
            <p className="mt-3 text-sm text-danger">
              {late === 1 ? "1 follow-up is late." : `${late} follow-ups are late.`} Clear those first, they cool fastest.
            </p>
          )}
          {!leads.length && (
            <Link href="/crm/capture" className={buttonClass("primary", "mt-6 rounded-full px-5")}>
              Capture a lead
            </Link>
          )}
        </div>
      </section>

      {leads.length > 0 && (
        <>
          <h2 className="mb-4 text-[15px] font-semibold tracking-tight">Due today and earlier</h2>
          <LeadTable leads={leads} options={options} empty="" />
        </>
      )}
    </>
  );
}
