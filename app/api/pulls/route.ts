import connectDB from "@/lib/mongodb";
import { isDemoSession, resolveActiveDemoSandbox } from "@/lib/demo/store";
import Integration from "@/models/Integration";
import PullRequest from "@/models/PullRequest";
import { NextRequest, NextResponse } from "next/server";
import { verifyActiveAuth } from "@/lib/auth-server";
import { IPullRequest } from "@/lib/types";
import { isAnyUser } from "@/lib/utils";

export async function GET(req: NextRequest) {
  try {
    const session = await verifyActiveAuth(req);
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (isDemoSession(session)) {
      const { state } = await resolveActiveDemoSandbox(session);
      const usernames = state.integrations.map((i) => i.githubUsername).filter(Boolean);
      const pulls = state.pullRequests.filter((pr) => isAnyUser(pr.author, usernames));
      return NextResponse.json(pulls, { status: 200 });
    }

    await connectDB();

    const githubIntegrations = await Integration.find({
      userId: session.id,
      provider: "github",
    }).lean();

    if (githubIntegrations.length === 0) {
      return NextResponse.json(
        { error: "GitHub integration not found" },
        { status: 404, statusText: "NOT FOUND" },
      );
    }

    const usernames = githubIntegrations
      .map((i) => i.githubUsername)
      .filter(Boolean);

    const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    const rawPulls: IPullRequest[] = await PullRequest.find({
      userId: session.id,
      $or: [
        { updatedAt: { $gte: thirtyDaysAgo } },
        { githubCreatedAt: { $gte: thirtyDaysAgo } },
      ],
    })
      .sort("-updatedAt")
      .limit(1000)
      .lean();

    const pulls = rawPulls.filter((pr) => isAnyUser(pr.author, usernames));

    return NextResponse.json(pulls, { status: 200, statusText: "OK" });
  } catch (error) {
    console.error(error);
    return NextResponse.json(
      { error: "Server Error" },
      { status: 500, statusText: "INTERNAL SERVER ERROR" },
    );
  }
}
