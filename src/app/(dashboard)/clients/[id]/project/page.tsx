import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Bone, Card, EmptyState } from "@/components/ui/form";
import { PageHeader } from "@/components/ui/page-header";
import { MilestoneForm } from "@/features/clients/components/milestone-form";
import { MilestoneList } from "@/features/clients/components/milestone-list";
import { addMilestone, deleteMilestone, moveMilestone, updateMilestone } from "@/features/clients/project-actions";
import { getClient, getMilestones, getProjectForClient } from "@/features/clients/queries";
import { PROJECT_STATUS_LABEL } from "@/features/clients/projects";

export const metadata = { title: "Project" };

async function Project({ params }: { params: Promise<{ id: string }> }) {
  const client = await getClient((await params).id);
  if (!client) notFound();
  const project = await getProjectForClient(client.id);
  if (!project) notFound();
  const milestones = await getMilestones(project.id);

  return (
    <>
      <PageHeader
        title={project.name}
        description={`${client.name} · ${PROJECT_STATUS_LABEL[project.status]}${project.phase ? ` · ${project.phase}` : ""}`}
      />
      <div className="flex flex-col gap-6">
        {milestones.length === 0 ? (
          <EmptyState title="No milestones yet">Add the first paid step below.</EmptyState>
        ) : (
          <MilestoneList
            milestones={milestones}
            actions={{
              update: updateMilestone.bind(null, project.id),
              remove: deleteMilestone.bind(null, project.id),
              move: moveMilestone.bind(null, project.id),
            }}
          />
        )}
        <Card title="Add milestone">
          <MilestoneForm action={addMilestone.bind(null, project.id)} />
        </Card>
      </div>
    </>
  );
}

export default function Page({ params }: PageProps<"/clients/[id]/project">) {
  return (
    <div className="mx-auto max-w-4xl">
      <ClientBack params={params} />
      <Suspense
        fallback={
          <div role="status" aria-label="Loading" className="flex flex-col gap-6">
            <Bone className="h-16 w-72" />
            <Bone className="h-32 w-full rounded-2xl" />
          </div>
        }
      >
        <Project params={params} />
      </Suspense>
    </div>
  );
}

async function ClientBack({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <Link href={`/clients/${id}`} className="mb-4 inline-block text-sm text-muted hover:text-foreground">
      ← Client
    </Link>
  );
}
