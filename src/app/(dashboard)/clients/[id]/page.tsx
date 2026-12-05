import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Bone } from "@/components/ui/form";
import { PageHeader } from "@/components/ui/page-header";
import { createClientLogin, resetClientPasscode, setClientLoginDisabled } from "@/features/clients/actions";
import { LoginCard } from "@/features/clients/components/login-card";
import { LoginStatus } from "@/features/clients/components/login-status";
import { getClient } from "@/features/clients/queries";
import { formatDateTime } from "@/lib/dates";

export const metadata = { title: "Client" };

async function Client({ params }: { params: Promise<{ id: string }> }) {
  const client = await getClient((await params).id);
  if (!client) notFound();
  const login = client.logins[0];

  return (
    <>
      <PageHeader
        title={client.name}
        description={
          <>
            {client.company || "No company"}
            {client.lead && (
              <>
                {" · "}
                <Link href={`/crm/leads/${client.lead.id}`} className="underline underline-offset-2 hover:text-foreground">
                  CRM lead: {client.lead.name}
                </Link>
              </>
            )}
            {client.archived_at && " · Archived"}
          </>
        }
      />
      <LoginCard
        key={client.id}
        login={
          login
            ? {
                username: login.username,
                displayName: login.display_name,
                email: login.email,
                lastLogin: login.last_login_at ? formatDateTime(login.last_login_at) : "Never",
                disabled: login.disabled_at !== null,
              }
            : null
        }
        status={<LoginStatus login={login} />}
        create={createClientLogin.bind(null, client.id)}
        reset={login ? resetClientPasscode.bind(null, client.id, login.id) : null}
        setDisabled={login ? setClientLoginDisabled.bind(null, client.id, login.id) : null}
      />
    </>
  );
}

export default function Page({ params }: PageProps<"/clients/[id]">) {
  return (
    <div className="mx-auto max-w-4xl">
      <Link href="/clients" className="mb-4 inline-block text-sm text-muted hover:text-foreground">
        ← All clients
      </Link>
      <Suspense
        fallback={
          <div role="status" aria-label="Loading" className="flex flex-col gap-6">
            <Bone className="h-16 w-72" />
            <Bone className="h-56 w-full rounded-2xl" />
          </div>
        }
      >
        <Client params={params} />
      </Suspense>
    </div>
  );
}
