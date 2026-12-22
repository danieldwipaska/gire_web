import mongoose from "mongoose";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { isDemoSession, resolveActiveDemoSandbox } from "@/lib/demo/store";
import connectDB from "@/lib/mongodb";
import { requirePageWorkspaceContext } from "@/lib/workspace";
import ActivityEvent from "@/models/ActivityEvent";
import Issue from "@/models/Issue";
import Project from "@/models/Project";
import PullRequest from "@/models/PullRequest";
import { IProject } from "@/lib/types";
import ProjectsClient from "../components/projects/ProjectsClient";

export default async function ProjectsPage() {
  const session = await getSession();
  if (!session) {
    redirect("/login");
  }

  const ctx = await requirePageWorkspaceContext(session.id);

  if (isDemoSession(session)) {
    const { state } = await resolveActiveDemoSandbox(
      session,
      ctx.activeWorkspace._id,
    );
    const workspaceProjects = state.projects.filter(
      (p) => p.workspaceId === ctx.activeWorkspace._id,
    );

    const availableRepos = Array.from(
      new Set(
        [
          ...state.pullRequests.map((r) => r.repoName),
          ...state.issues.map((r) => r.repoName),
          ...state.activityEvents.map((r) => r.repoName),
        ].filter((r): r is string => typeof r === "string" && r.includes("/")),
      ),
    ).sort();

    const repoStats = new Map<
      string,
      { openPRs: number; mergedPRs: number; openIssues: number }
    >();
    for (const pr of state.pullRequests) {
      const prev = repoStats.get(pr.repoName) || {
        openPRs: 0,
        mergedPRs: 0,
        openIssues: 0,
      };
      if (pr.state === "open") prev.openPRs += 1;
      else if (pr.mergedAt) prev.mergedPRs += 1;
      repoStats.set(pr.repoName, prev);
    }
    for (const issue of state.issues) {
      if (issue.state !== "open") continue;
      const prev = repoStats.get(issue.repoName) || {
        openPRs: 0,
        mergedPRs: 0,
        openIssues: 0,
      };
      prev.openIssues += 1;
      repoStats.set(issue.repoName, prev);
    }

    const projects = (
      JSON.parse(JSON.stringify(workspaceProjects)) as IProject[]
    ).map((p) => {
      let openPRs = 0;
      let mergedPRs = 0;
      let openIssues = 0;
      for (const r of p.repos || []) {
        const s = repoStats.get(r);
        if (s) {
          openPRs += s.openPRs;
          mergedPRs += s.mergedPRs;
          openIssues += s.openIssues;
        }
      }
      return {
        ...p,
        stats: { openPRs, mergedPRs, openIssues },
      };
    });

    return (
      <ProjectsClient
        projects={projects}
        availableRepos={availableRepos}
      />
    );
  }

  await connectDB();

  const userObjectId = new mongoose.Types.ObjectId(session.id);

  const [projectsRaw, prAgg, issueAgg, eventDistinct] = await Promise.all([
    Project.find({
      workspaceId: ctx.activeWorkspace._id,
    })
      .sort({ updatedAt: -1 })
      .lean(),
    PullRequest.aggregate<{
      _id: string;
      openPRs: number;
      mergedPRs: number;
    }>([
      { $match: { userId: userObjectId, repoName: { $ne: null } } },
      {
        $group: {
          _id: "$repoName",
          openPRs: { $sum: { $cond: [{ $eq: ["$state", "open"] }, 1, 0] } },
          mergedPRs: {
            $sum: {
              $cond: [
                {
                  $and: [
                    { $ne: ["$state", "open"] },
                    { $ne: ["$mergedAt", null] },
                  ],
                },
                1,
                0,
              ],
            },
          },
        },
      },
    ]),
    Issue.aggregate<{ _id: string; openIssues: number }>([
      { $match: { userId: userObjectId, repoName: { $ne: null } } },
      {
        $group: {
          _id: "$repoName",
          openIssues: { $sum: { $cond: [{ $eq: ["$state", "open"] }, 1, 0] } },
        },
      },
    ]),
    ActivityEvent.distinct("repoName", { userId: session.id }),
  ]);

  const availableRepos = Array.from(
    new Set(
      [
        ...prAgg.map((r) => r._id),
        ...issueAgg.map((r) => r._id),
        ...eventDistinct,
      ].filter((r): r is string => typeof r === "string" && r.includes("/")),
    ),
  ).sort();

  // Precompute stats per repo from aggregated counts
  const repoStats = new Map<
    string,
    { openPRs: number; mergedPRs: number; openIssues: number }
  >();
  for (const pr of prAgg) {
    if (!pr._id) continue;
    repoStats.set(pr._id, {
      openPRs: pr.openPRs,
      mergedPRs: pr.mergedPRs,
      openIssues: 0,
    });
  }
  for (const issue of issueAgg) {
    if (!issue._id) continue;
    const prev = repoStats.get(issue._id) || {
      openPRs: 0,
      mergedPRs: 0,
      openIssues: 0,
    };
    prev.openIssues = issue.openIssues;
    repoStats.set(issue._id, prev);
  }

  const projects = (JSON.parse(JSON.stringify(projectsRaw)) as IProject[]).map(
    (p) => {
      let openPRs = 0;
      let mergedPRs = 0;
      let openIssues = 0;
      for (const r of p.repos || []) {
        const s = repoStats.get(r);
        if (s) {
          openPRs += s.openPRs;
          mergedPRs += s.mergedPRs;
          openIssues += s.openIssues;
        }
      }
      return {
        ...p,
        stats: { openPRs, mergedPRs, openIssues },
      };
    },
  );

  return (
    <ProjectsClient projects={projects} availableRepos={availableRepos} />
  );
}

