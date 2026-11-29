import mongoose from "mongoose";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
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

