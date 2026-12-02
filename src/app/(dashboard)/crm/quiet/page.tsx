import { EmptyState } from "@/components/ui/form";
import { PageHeader } from "@/components/ui/page-header";
import { LeadTable } from "@/features/crm/components/lead-table";
import { getOptions, getQuietLeads } from "@/features/crm/queries";

export const metadata = { title: "CRM: Gone quiet" };

export default async function Page() {
  const [leads, options] = await Promise.all([getQuietLeads(), getOptions()]);

  const groups = [
    ...options.quiet_reason.map((r) => ({ key: r.id, label: r.label, leads: leads.filter((l) => l.quiet_reason_id === r.id) })),
    { key: "none", label: "No reason set", leads: leads.filter((l) => !l.quiet_reason_id) },
  ].filter((g) => g.leads.length > 0);

  const who = leads.length === 1 ? "1 lead has" : `${leads.length} leads have`;

  return (
    <>
      <PageHeader
        title="Gone quiet"
        description={leads.length ? `${who} stopped replying, grouped by why. A light nudge often brings them back.` : undefined}
      />
      {!groups.length && (
        <EmptyState title="Everyone is still talking">
          No leads have gone quiet. When one does, they show up here by reason.
        </EmptyState>
      )}
      <div className="flex flex-col gap-10">
        {groups.map((g) => (
          <section key={g.key}>
            <h2 className="mb-4 flex items-baseline gap-2 text-[15px] font-semibold tracking-tight">
              {g.label}
              <span className="text-sm font-normal text-muted tabular-nums">{g.leads.length}</span>
            </h2>
            <LeadTable leads={g.leads} options={options} empty="" />
          </section>
        ))}
      </div>
    </>
  );
}
