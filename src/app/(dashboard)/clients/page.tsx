import Link from "next/link";
import { Suspense } from "react";
import { Avatar } from "@/components/ui/avatar";
import { Bone, Card, Chip, EmptyState } from "@/components/ui/form";
import { PageHeader } from "@/components/ui/page-header";
import { createClient, createDemo } from "@/features/clients/actions";
import { DemoCard } from "@/features/clients/components/demo-card";
import { ClientForm } from "@/features/clients/components/client-form";
import { LoginStatus } from "@/features/clients/components/login-status";
import { getClients, getLeadChoices } from "@/features/clients/queries";
import { formatDateTime } from "@/lib/dates";

export const metadata = { title: "Clients" };

async function Clients() {
  const [clients, leads] = await Promise.all([getClients(), getLeadChoices()]);
  return (
    <div className="flex flex-col gap-6">
      <Card title="New client">
        <ClientForm action={createClient} leads={leads} />
      </Card>
      {!clients.some((c) => c.is_demo) && <DemoCard create={createDemo} />}
      {clients.length === 0 ? (
        <EmptyState title="No clients yet">Add the first one above, then create their portal login.</EmptyState>
      ) : (
        <ul className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-surface">
          {clients.map((client) => {
            const login = client.logins[0];
            return (
              <li key={client.id}>
                <Link href={`/clients/${client.id}`} className="flex flex-wrap items-center gap-3 px-4 py-3.5 hover:bg-raised/60">
                  <Avatar name={client.name} />
                  <span className="min-w-0 flex-1 basis-40">
                    <span className="block truncate text-sm font-semibold text-foreground">
                      {client.name} {client.is_demo && <Chip tone="accent">Demo</Chip>}
                    </span>
                    <span className="block truncate text-xs text-muted">{client.company || "No company"}</span>
                  </span>
                  <span className="text-xs text-muted tabular-nums">
                    {login?.last_login_at ? `Last login ${formatDateTime(login.last_login_at)}` : "Never logged in"}
                  </span>
                  <LoginStatus login={login} />
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

export default function Page() {
  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader title="Clients" description="Paying clients and their logins for the client portal." />
      <Suspense
        fallback={
          <div role="status" aria-label="Loading" className="flex flex-col gap-6">
            <Bone className="h-40 w-full rounded-2xl" />
            <Bone className="h-48 w-full rounded-2xl" />
          </div>
        }
      >
        <Clients />
      </Suspense>
    </div>
  );
}
