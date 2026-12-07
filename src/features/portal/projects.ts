import "server-only";
import { portalError } from "./errors";
import type { PortalSession } from "./guard";
import { supabaseProjectReader, type ProjectReader } from "./project-reader";
import { supabaseRequestStore, type RequestStore } from "./request-store";
import { currentMilestone, toMilestone, toProject, toUpdate } from "./project-shapes";

// Read-only project data for the portal (PORTAL-API.md, Milestone 2). The route has already checked the session.
// Every read is scoped to session.client.id; a project of another client answers 404, the same as a missing one.

const notFound = () => portalError(404, "not_found", "We could not find that project.");
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function listProjects({ client }: PortalSession, reader: ProjectReader = supabaseProjectReader) {
  const project = await reader.projectForClient(client.id);
  return Response.json({ projects: project ? [{ id: project.id, name: project.name, status: project.status }] : [] });
}

/** The project if it is this client's, otherwise null. A malformed id is just "not found". */
async function own(session: PortalSession, id: string, reader: ProjectReader) {
  if (!UUID.test(id)) return null;
  return reader.projectForClient(session.client.id, id);
}

export async function getProject(
  session: PortalSession,
  id: string,
  reader: ProjectReader = supabaseProjectReader,
  store: Pick<RequestStore, "openCounts"> = supabaseRequestStore,
) {
  const project = await own(session, id, reader);
  if (!project) return notFound();
  const [milestones, updates, counts] = await Promise.all([
    reader.milestones(project.id),
    reader.publishedUpdates(project.id, 1),
    store.openCounts(project.id),
  ]);
  const current = currentMilestone(milestones);
  return Response.json({
    project: toProject(project),
    currentMilestone: current ? toMilestone(current) : null,
    latestUpdate: updates[0] ? toUpdate(updates[0]) : null,
    counts,
  });
}

export async function getMilestones(session: PortalSession, id: string, reader: ProjectReader = supabaseProjectReader) {
  const project = await own(session, id, reader);
  if (!project) return notFound();
  return Response.json({ milestones: (await reader.milestones(project.id)).map(toMilestone) });
}

export async function getUpdates(session: PortalSession, id: string, reader: ProjectReader = supabaseProjectReader) {
  const project = await own(session, id, reader);
  if (!project) return notFound();
  return Response.json({ updates: (await reader.publishedUpdates(project.id)).map(toUpdate) });
}
