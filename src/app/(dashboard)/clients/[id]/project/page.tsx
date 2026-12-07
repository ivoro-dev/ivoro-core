import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Bone, Card, EmptyState } from "@/components/ui/form";
import { PageHeader } from "@/components/ui/page-header";
import { ApprovalForm } from "@/features/clients/components/approval-form";
import { ApprovalList } from "@/features/clients/components/approval-list";
import { FileList } from "@/features/clients/components/file-list";
import { FileUpload } from "@/features/clients/components/file-upload";
import { NeedForm } from "@/features/clients/components/need-form";
import { NeedList } from "@/features/clients/components/need-list";
import { MilestoneForm } from "@/features/clients/components/milestone-form";
import { MilestoneList } from "@/features/clients/components/milestone-list";
import { UpdateForm } from "@/features/clients/components/update-form";
import { UpdateList } from "@/features/clients/components/update-list";
import {
  addMilestone,
  addUpdate,
  deleteMilestone,
  deleteUpdate,
  moveMilestone,
  publishUpdate,
  unpublishUpdate,
  updateMilestone,
  updateUpdate,
} from "@/features/clients/project-actions";
import { completeUpload, deleteFile, getDownloadUrl, startUpload } from "@/features/clients/file-actions";
import {
  addApproval,
  addNeed,
  deleteApproval,
  deleteNeed,
  setNeedDone,
  updateApproval,
  updateNeed,
} from "@/features/clients/request-actions";
import {
  getApprovals,
  getClient,
  getFiles,
  getMilestones,
  getNeeds,
  getProjectForClient,
  getUpdates,
} from "@/features/clients/queries";
import { PROJECT_STATUS_LABEL } from "@/features/clients/projects";

export const metadata = { title: "Project" };

async function Project({ params }: { params: Promise<{ id: string }> }) {
  const client = await getClient((await params).id);
  if (!client) notFound();
  const project = await getProjectForClient(client.id);
  if (!project) notFound();
  const [milestones, updates, needs, approvals, files] = await Promise.all([
    getMilestones(project.id),
    getUpdates(project.id),
    getNeeds(project.id),
    getApprovals(project.id),
    getFiles(project.id),
  ]);
  const milestoneChoices = milestones.map((m) => ({ id: m.id, title: m.title }));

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
        <h2 className="mt-4 text-lg font-semibold">Approvals</h2>
        <Card title="Request approval">
          <ApprovalForm action={addApproval.bind(null, project.id)} milestones={milestoneChoices} />
        </Card>
        {approvals.length === 0 ? (
          <EmptyState title="No approvals yet">The client decides here once, and the decision is final.</EmptyState>
        ) : (
          <ApprovalList
            approvals={approvals}
            milestones={milestoneChoices}
            actions={{ update: updateApproval.bind(null, project.id), remove: deleteApproval.bind(null, project.id) }}
          />
        )}
        <h2 className="mt-4 text-lg font-semibold">What we need from the client</h2>
        <Card title="Add request">
          <NeedForm action={addNeed.bind(null, project.id)} />
        </Card>
        {needs.length === 0 ? (
          <EmptyState title="Nothing requested yet">Add what you need: logins, copy, photos.</EmptyState>
        ) : (
          <NeedList
            needs={needs}
            actions={{
              update: updateNeed.bind(null, project.id),
              setDone: setNeedDone.bind(null, project.id),
              remove: deleteNeed.bind(null, project.id),
            }}
          />
        )}
        <h2 className="mt-4 text-lg font-semibold">Files</h2>
        <Card title="Upload a file">
          <FileUpload
            start={startUpload.bind(null, client.id, project.id)}
            complete={completeUpload.bind(null, client.id, project.id)}
            needs={needs.map((n) => ({ id: n.id, title: n.title }))}
            approvals={approvals.map((a) => ({ id: a.id, title: a.title }))}
          />
        </Card>
        {files.length === 0 ? (
          <EmptyState title="No files yet">Deliverables you upload and files the client sends show here.</EmptyState>
        ) : (
          <FileList
            files={files}
            actions={{ getUrl: getDownloadUrl.bind(null, project.id), remove: deleteFile.bind(null, project.id) }}
          />
        )}
        <h2 className="mt-4 text-lg font-semibold">Updates</h2>
        <Card title="Write update">
          <UpdateForm action={addUpdate.bind(null, project.id)} />
        </Card>
        {updates.length === 0 ? (
          <EmptyState title="No updates yet">Drafts stay private until you publish them.</EmptyState>
        ) : (
          <UpdateList
            updates={updates}
            actions={{
              update: updateUpdate.bind(null, project.id),
              publish: publishUpdate.bind(null, project.id),
              unpublish: unpublishUpdate.bind(null, project.id),
              remove: deleteUpdate.bind(null, project.id),
            }}
          />
        )}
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
