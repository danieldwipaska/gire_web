import { cache } from "react";
import connectDB from "@/lib/mongodb";
import { isDemoUserId, resolveActiveDemoSandbox } from "@/lib/demo/store";
import Project from "@/models/Project";
import { IProject } from "@/lib/types";

const withRequestCache =
  typeof cache === "function"
    ? cache
    : <T extends (...args: never[]) => unknown>(fn: T): T => fn;

export interface ContextScope {
  projects: IProject[];
  allowedRepos: string[] | null;
  activeContext: string;
  activeProjectId: string;
}

export const getContextScope = withRequestCache(
  async (
    userId: string,
    contextParam?: string,
    projectParam?: string,
    workspaceId?: string,
  ): Promise<ContextScope> => {
  let projects: IProject[];

  if (isDemoUserId(userId)) {
    const { state, activeWorkspaceId } = await resolveActiveDemoSandbox();
    const targetWsId = workspaceId || activeWorkspaceId;
    projects = JSON.parse(
      JSON.stringify(state.projects.filter((p) => p.workspaceId === targetWsId)),
    ) as IProject[];
  } else {
    await connectDB();

    const query = workspaceId
      ? { workspaceId }
      : { $or: [{ ownerId: userId }, { "members.userId": userId }] };

    const projectsRaw = await Project.find(query)
      .sort({ updatedAt: -1 })
      .lean();

    projects = JSON.parse(JSON.stringify(projectsRaw)) as IProject[];
  }

  const activeProjectId = projectParam || "";
  const activeContext = contextParam || "all";

  if (activeProjectId) {
    const found = projects.find((p) => p._id === activeProjectId);
    return {
      projects,
      allowedRepos: found ? found.repos || [] : [],
      activeContext: found?.category || "all",
      activeProjectId,
    };
  }

  if (
    activeContext === "office" ||
    activeContext === "freelance" ||
    activeContext === "personal"
  ) {
    const repoSet = new Set<string>();
    for (const p of projects) {
      if (p.category === activeContext) {
        for (const r of p.repos || []) {
          repoSet.add(r);
        }
      }
    }
    return {
      projects,
      allowedRepos: Array.from(repoSet),
      activeContext,
      activeProjectId: "",
    };
  }

  return {
    projects,
    allowedRepos: null,
    activeContext: "all",
    activeProjectId: "",
  };
  },
);
