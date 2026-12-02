import Link from "next/link";
import { buttonClass, inputClass } from "@/components/ui/form";
import { PageHeader } from "@/components/ui/page-header";
import { LeadTable } from "@/features/crm/components/lead-table";
import { getLeads, getOptions } from "@/features/crm/queries";
import { cn } from "@/lib/utils";

export const metadata = { title: "CRM: All leads" };

export default async function Page({ searchParams }: PageProps<"/crm/leads">) {
  const params = await searchParams;
  const q = typeof params.q === "string" ? params.q : "";
  const includeClosed = params.closed === "1";
  const [leads, options] = await Promise.all([getLeads({ q, includeClosed }), getOptions()]);

  const count = `${leads.length} ${includeClosed ? "" : "open "}${leads.length === 1 ? "lead" : "leads"}`;

  return (
    <>
      <PageHeader title="All leads" description={q ? `${count} matching "${q}".` : `${count}.`} />
      <form className="mb-6 flex flex-wrap items-center gap-3" role="search">
        <div className="relative min-w-0 flex-1 basis-64">
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted"
          >
            <circle cx="11" cy="11" r="6.5" />
            <path d="m20 20-4.2-4.2" />
          </svg>
          <input
            name="q"
            type="search"
            defaultValue={q}
            placeholder="Search by name, business or email"
            aria-label="Search leads"
            className={cn(inputClass, "rounded-full py-2.5 pl-10")}
          />
        </div>
        <label className="flex cursor-pointer items-center gap-2 rounded-full border border-border bg-surface px-3.5 py-2 text-sm text-body has-checked:border-accent/50 has-checked:text-foreground">
          <input type="checkbox" name="closed" value="1" defaultChecked={includeClosed} className="accent-(--accent)" />
          Include closed
        </label>
        <button type="submit" className={buttonClass("secondary", "rounded-full px-5")}>
          Search
        </button>
        {(q || includeClosed) && (
          <Link href="/crm/leads" className={buttonClass("ghost", "rounded-full")}>
            Clear
          </Link>
        )}
      </form>
      <LeadTable
        leads={leads}
        options={options}
        emptyTitle={q ? "No one matches that" : "No leads yet"}
        empty={q ? "Try part of a name, the business or an email address." : "Capture your first prospect and they show up here."}
        emptyAction={
          !q && (
            <Link href="/crm/capture" className={buttonClass("secondary", "rounded-full px-5")}>
              Capture a lead
            </Link>
          )
        }
      />
    </>
  );
}
