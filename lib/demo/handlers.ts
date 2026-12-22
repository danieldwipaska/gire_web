import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { SessionPayload, WORKSPACE_COOKIE_NAME } from "@/lib/auth";
import { isE2eeEnvelope } from "@/lib/security/e2ee";
import { sanitizeNoteHtml } from "@/lib/security/sanitize";
import { isValidFigmaUrl } from "@/lib/utils";
import {
  DEMO_USER_ID,
  DEMO_USER_NAME,
  DemoNoteRecord,
  DemoProjectRecord,
  DemoTaskRecord,
  makeDetailKey,
} from "./data";
import {
  generateDemoObjectId,
  getDemoGitHubDetail,
  resolveActiveDemoSandbox,
} from "./store";

export async function handleDemoGitHubDetail(
  session: SessionPayload,
  kind: "pr" | "issue",
  repo: string,
  number: number,
) {
  const { state } = await resolveActiveDemoSandbox(session);
  const detail = getDemoGitHubDetail(state, kind, repo, number);
  return NextResponse.json(detail);
}

export async function handleDemoGitHubAction(
  session: SessionPayload,
  payload: {
    kind: "pr" | "issue";
    repo: string;
    number: number;
    action: "comment" | "review" | "merge" | "close" | "reopen";
    body?: string;
    reviewEvent?: "APPROVE" | "REQUEST_CHANGES" | "COMMENT";
    mergeMethod?: "merge" | "squash" | "rebase";
  },
) {
  const { state } = await resolveActiveDemoSandbox(session);
  const { kind, repo, number, action, body, reviewEvent, mergeMethod } = payload;
  const detail = getDemoGitHubDetail(state, kind, repo, number);
  const now = new Date().toISOString();
  const actor = repo.startsWith("client/") ? "alex-freelance" : "alex-acme";
  const targetUrl = `https://github.com/${repo}/${kind === "pr" ? "pull" : "issues"}/${number}`;

  if (action === "comment") {
    if (!body?.trim()) {
      return NextResponse.json(
        { error: "Comment body is required" },
        { status: 400 },
      );
    }
    detail.comments.push({
      id: Date.now(),
      user: actor,
      body: body.trim(),
      createdAt: now,
      kind: "comment",
    });
    detail.updatedAt = now;

    if (kind === "pr") {
      const pr = state.pullRequests.find(
        (p) => p.url.toLowerCase() === targetUrl.toLowerCase(),
      );
      if (pr) {
        pr.comments = (pr.comments || 0) + 1;
        pr.updatedAt = now;
      }
    }

    state.activityEvents.unshift({
      _id: generateDemoObjectId(),
      userId: DEMO_USER_ID,
      githubEventId: `demo-act-${Date.now()}`,
      type: kind === "pr" ? "pr_commented" : "issue_commented",
      rawType: "IssueCommentEvent",
      action: "created",
      actor,
      repoName: repo,
      targetType: kind,
      targetNumber: number,
      title: detail.title,
      description: body.trim().slice(0, 140),
      url: targetUrl,
      occurredAt: now,
    });

    return NextResponse.json({ message: "Comment posted (Sandbox)" });
  }

  if (kind === "pr" && action === "review") {
    const event = reviewEvent || "COMMENT";
    if (event !== "APPROVE" && !body?.trim()) {
      return NextResponse.json(
        { error: "Review comment is required for this review type" },
        { status: 400 },
      );
    }
    const mappedState =
      event === "APPROVE"
        ? "APPROVED"
        : event === "REQUEST_CHANGES"
          ? "CHANGES_REQUESTED"
          : "COMMENTED";

    detail.comments.push({
      id: Date.now(),
      user: actor,
      body: body?.trim() || (event === "APPROVE" ? "Approved in sandbox review" : ""),
      createdAt: now,
      kind: "review",
      reviewState: mappedState,
    });
    detail.updatedAt = now;

    const pr = state.pullRequests.find(
      (p) => p.url.toLowerCase() === targetUrl.toLowerCase(),
    );
    if (pr) {
      pr.reviewedByMe = true;
      pr.myReviewState = mappedState;
      pr.reviewRequested = false;
      pr.updatedAt = now;
      pr.comments = (pr.comments || 0) + 1;
    }

    state.activityEvents.unshift({
      _id: generateDemoObjectId(),
      userId: DEMO_USER_ID,
      githubEventId: `demo-act-${Date.now()}`,
      type: "pr_reviewed",
      rawType: "PullRequestReviewEvent",
      action: "submitted",
      actor,
      repoName: repo,
      targetType: "pr",
      targetNumber: number,
      title: detail.title,
      description: body?.trim()
        ? `${event.toLowerCase().replace(/_/g, " ")}: ${body.trim().slice(0, 120)}`
        : `Submitted review (${event.toLowerCase().replace(/_/g, " ")})`,
      url: targetUrl,
      occurredAt: now,
    });

    return NextResponse.json({ message: "Review submitted (Sandbox)" });
  }

  if (kind === "pr" && action === "merge") {
    detail.state = "closed";
    detail.merged = true;
    detail.mergedAt = now;
    detail.closedAt = now;
    detail.updatedAt = now;

    const pr = state.pullRequests.find(
      (p) => p.url.toLowerCase() === targetUrl.toLowerCase(),
    );
    if (pr) {
      pr.state = "closed";
      pr.mergedAt = now;
      pr.closedAt = now;
      pr.updatedAt = now;
    }

    state.activityEvents.unshift({
      _id: generateDemoObjectId(),
      userId: DEMO_USER_ID,
      githubEventId: `demo-act-${Date.now()}`,
      type: "pr_merged",
      rawType: "PullRequestEvent",
      action: "closed",
      actor,
      repoName: repo,
      targetType: "pr",
      targetNumber: number,
      title: detail.title,
      description: `Merged pull request (${mergeMethod || "merge"})`,
      url: targetUrl,
      occurredAt: now,
    });

    return NextResponse.json({ message: "Pull request merged (Sandbox)" });
  }

  if (action === "close" || action === "reopen") {
    const nextState = action === "close" ? "closed" : "open";
    detail.state = nextState;
    detail.closedAt = action === "close" ? now : null;
    detail.updatedAt = now;

    if (kind === "pr") {
      const pr = state.pullRequests.find(
        (p) => p.url.toLowerCase() === targetUrl.toLowerCase(),
      );
      if (pr) {
        pr.state = nextState;
        pr.closedAt = action === "close" ? now : null;
        pr.updatedAt = now;
      }
      state.activityEvents.unshift({
        _id: generateDemoObjectId(),
        userId: DEMO_USER_ID,
        githubEventId: `demo-act-${Date.now()}`,
        type: action === "close" ? "pr_closed" : "pr_updated",
        rawType: "PullRequestEvent",
        action: action === "close" ? "closed" : "reopened",
        actor,
        repoName: repo,
        targetType: "pr",
        targetNumber: number,
        title: detail.title,
        description:
          action === "close" ? "Closed pull request" : "Reopened pull request",
        url: targetUrl,
        occurredAt: now,
      });
    } else {
      const issue = state.issues.find(
        (i) => i.url.toLowerCase() === targetUrl.toLowerCase(),
      );
      if (issue) {
        issue.state = nextState;
        issue.closedAt = action === "close" ? now : null;
        issue.updatedAt = now;
      }
      state.activityEvents.unshift({
        _id: generateDemoObjectId(),
        userId: DEMO_USER_ID,
        githubEventId: `demo-act-${Date.now()}`,
        type: action === "close" ? "issue_closed" : "issue_opened",
        rawType: "IssuesEvent",
        action: action === "close" ? "closed" : "reopened",
        actor,
        repoName: repo,
        targetType: "issue",
        targetNumber: number,
        title: detail.title,
        description: action === "close" ? "Closed issue" : "Reopened issue",
        url: targetUrl,
        occurredAt: now,
      });
    }

    state.githubDetails[makeDetailKey(kind, repo, number)] = detail;

    return NextResponse.json({
      message: `${kind === "pr" ? "Pull request" : "Issue"} ${nextState} (Sandbox)`,
    });
  }

  return NextResponse.json({ error: "Unsupported action" }, { status: 400 });
}

export async function createDemoSyncStream(session: SessionPayload) {
  const { state } = await resolveActiveDemoSandbox(session);
  const { readable, writable } = new TransformStream();
  const writer = writable.getWriter();
  const encoder = new TextEncoder();

  const steps = [
    { progress: 15, message: "[@alex-acme (1/2)] Fetching open pull requests & reviews..." },
    { progress: 42, message: "[@alex-acme (1/2)] Indexing activity timeline & CI checks..." },
    { progress: 70, message: "[@alex-freelance (2/2)] Syncing client/finpay-sdk issues & PRs..." },
    { progress: 95, message: "[@alex-freelance (2/2)] Refreshing sandbox telemetry..." },
  ];

  (async () => {
    try {
      for (const step of steps) {
        await writer.write(encoder.encode(`${JSON.stringify(step)}\n`));
        await new Promise((r) => setTimeout(r, 180));
      }
      const now = new Date().toISOString();
      for (const integration of state.integrations) {
        integration.lastSync = now;
      }
      await writer.write(
        encoder.encode(
          `${JSON.stringify({ progress: 100, message: "Sandbox sync complete" })}\n`,
        ),
      );
      await writer.close();
    } catch {
      try {
        await writer.close();
      } catch {
        // Ignore close errors
      }
    }
  })();

  return new NextResponse(readable, {
    headers: {
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "Cache-Control": "no-store, no-transform",
      "X-Accel-Buffering": "no",
    },
  });
}

export async function handleDemoProjectsGet(
  session: SessionPayload,
  cookieWs?: string,
) {
  const { state, activeWorkspaceId } = await resolveActiveDemoSandbox(
    session,
    cookieWs,
  );
  return NextResponse.json(
    state.projects.filter((p) => p.workspaceId === activeWorkspaceId),
  );
}

export async function handleDemoProjectsPost(
  session: SessionPayload,
  cookieWs: string | undefined,
  body: Record<string, unknown>,
) {
  const { state, activeWorkspaceId } = await resolveActiveDemoSandbox(
    session,
    cookieWs,
  );
  const name = typeof body?.name === "string" ? body.name.trim() : "";
  if (!name) {
    return NextResponse.json(
      { error: "Project name is required" },
      { status: 400 },
    );
  }

  const category =
    body?.category === "freelance" || body?.category === "personal"
      ? body.category
      : "office";
  const repos = Array.isArray(body?.repos)
    ? Array.from(
        new Set(
          body.repos
            .map((r) => (typeof r === "string" ? r.trim() : ""))
            .filter(Boolean),
        ),
      )
    : [];

  const figmaLinks: { title: string; url: string; kind: "design" | "prototype" }[] =
    [];
  if (Array.isArray(body?.figmaLinks)) {
    for (const link of body.figmaLinks) {
      const l = link as Record<string, unknown>;
      const url = typeof l?.url === "string" ? l.url.trim() : "";
      if (!url) continue;
      if (!isValidFigmaUrl(url)) {
        return NextResponse.json(
          { error: `Invalid Figma URL: ${url}` },
          { status: 400 },
        );
      }
      figmaLinks.push({
        title:
          typeof l?.title === "string" && l.title.trim()
            ? l.title.trim()
            : "Figma Design",
        url,
        kind: l?.kind === "prototype" ? "prototype" : "design",
      });
    }
  }

  const now = new Date().toISOString();
  const project: DemoProjectRecord = {
    _id: generateDemoObjectId(),
    workspaceId: activeWorkspaceId,
    name,
    description:
      typeof body?.description === "string" ? body.description.trim() : "",
    category,
    clientOrTeam:
      typeof body?.clientOrTeam === "string" ? body.clientOrTeam.trim() : "",
    status: "active",
    color: typeof body?.color === "string" ? body.color : "indigo",
    ownerId: DEMO_USER_ID,
    members: [
      {
        userId: DEMO_USER_ID,
        role: "owner",
        name: DEMO_USER_NAME,
        email: "alex.rivera@gire.dev",
      },
    ],
    repos,
    figmaLinks,
    createdAt: now,
    updatedAt: now,
  };

  state.projects.unshift(project);
  return NextResponse.json(project, { status: 201 });
}

export async function handleDemoProjectById(
  method: "GET" | "PATCH" | "DELETE",
  session: SessionPayload,
  id: string,
  cookieWs?: string,
  body?: Record<string, unknown>,
) {
  const { state, activeWorkspaceId } = await resolveActiveDemoSandbox(
    session,
    cookieWs,
  );
  const idx = state.projects.findIndex(
    (p) => p._id === id && p.workspaceId === activeWorkspaceId,
  );
  if (idx === -1) {
    return NextResponse.json({ error: "Project not found" }, { status: 404 });
  }
  const project = state.projects[idx];

  if (method === "GET") {
    return NextResponse.json(project);
  }

  if (method === "DELETE") {
    state.projects.splice(idx, 1);
    return NextResponse.json({ message: "Project deleted" });
  }

  if (body) {
    if (typeof body.name === "string" && body.name.trim()) {
      project.name = body.name.trim();
    }
    if (typeof body.description === "string") {
      project.description = body.description.trim();
    }
    if (
      body.category === "office" ||
      body.category === "freelance" ||
      body.category === "personal"
    ) {
      project.category = body.category;
    }
    if (typeof body.clientOrTeam === "string") {
      project.clientOrTeam = body.clientOrTeam.trim();
    }
    if (
      body.status === "active" ||
      body.status === "on_hold" ||
      body.status === "completed" ||
      body.status === "archived"
    ) {
      project.status = body.status;
    }
    if (Array.isArray(body.repos)) {
      project.repos = Array.from(
        new Set(
          body.repos
            .map((r) => (typeof r === "string" ? r.trim() : ""))
            .filter(Boolean),
        ),
      );
    }
    if (Array.isArray(body.figmaLinks)) {
      const nextLinks: {
        _id: string;
        title: string;
        url: string;
        kind: "design" | "prototype";
      }[] = [];
      for (const link of body.figmaLinks) {
        const l = link as Record<string, unknown>;
        const url = typeof l?.url === "string" ? l.url.trim() : "";
        if (!url) continue;
        if (!isValidFigmaUrl(url)) {
          return NextResponse.json(
            { error: `Invalid Figma URL: ${url}` },
            { status: 400 },
          );
        }
        nextLinks.push({
          _id:
            typeof l._id === "string" && l._id
              ? l._id
              : generateDemoObjectId(),
          title:
            typeof l?.title === "string" && l.title.trim()
              ? l.title.trim()
              : "Figma Design",
          url,
          kind: l?.kind === "prototype" ? "prototype" : "design",
        });
      }
      project.figmaLinks = nextLinks;
    }
    if (typeof body.addMemberEmail === "string" && body.addMemberEmail.trim()) {
      const email = body.addMemberEmail.trim().toLowerCase();
      const wsMembers = state.membersByWorkspace[activeWorkspaceId] || [];
      const targetUser = wsMembers.find((u) => u.email.toLowerCase() === email);
      if (!targetUser) {
        return NextResponse.json(
          { error: `User ${email} is not a member of this Workspace` },
          { status: 404 },
        );
      }
      if (!project.members.some((m) => m.userId === targetUser._id)) {
        project.members.push({
          userId: targetUser._id,
          role: "member",
          name: targetUser.name,
          email: targetUser.email,
        });
      }
    }
    if (typeof body.removeMemberId === "string") {
      project.members = project.members.filter(
        (m) => m.userId !== body.removeMemberId || m.userId === project.ownerId,
      );
    }
    project.updatedAt = new Date().toISOString();
  }

  return NextResponse.json(project);
}

export async function handleDemoNotesGet(
  session: SessionPayload,
  cookieWs?: string,
  projectId?: string | null,
) {
  const { state, activeWorkspaceId } = await resolveActiveDemoSandbox(
    session,
    cookieWs,
  );
  const filtered = state.notes.filter(
    (n) =>
      n.workspaceId === activeWorkspaceId &&
      (!projectId || n.projectId === projectId),
  );
  return NextResponse.json(filtered);
}

export async function handleDemoNotesPost(
  session: SessionPayload,
  cookieWs: string | undefined,
  body: Record<string, unknown>,
) {
  const { state, activeWorkspaceId } = await resolveActiveDemoSandbox(
    session,
    cookieWs,
  );
  const title =
    typeof body?.title === "string" && body.title.trim()
      ? body.title.trim().slice(0, 200)
      : "Untitled Note";
  const rawContent = typeof body?.content === "string" ? body.content : "";
  if (rawContent.length > 500_000) {
    return NextResponse.json(
      { error: "Note content exceeds maximum length" },
      { status: 400 },
    );
  }
  const isEncrypted = Boolean(body?.isEncrypted);
  if (isEncrypted && rawContent && !isE2eeEnvelope(rawContent)) {
    return NextResponse.json(
      { error: "Invalid E2EE encrypted note payload" },
      { status: 400 },
    );
  }
  const content = isEncrypted ? rawContent : sanitizeNoteHtml(rawContent);
  const tags = Array.isArray(body?.tags)
    ? Array.from(
        new Set(
          body.tags
            .map((t) => (typeof t === "string" ? t.trim() : ""))
            .filter(Boolean),
        ),
      )
    : [];

  const proj =
    typeof body?.projectId === "string"
      ? state.projects.find(
          (p) => p._id === body.projectId && p.workspaceId === activeWorkspaceId,
        )
      : undefined;

  const now = new Date().toISOString();
  const note: DemoNoteRecord = {
    _id: generateDemoObjectId(),
    userId: DEMO_USER_ID,
    workspaceId: activeWorkspaceId,
    authorName: DEMO_USER_NAME,
    projectId: proj ? proj._id : null,
    projectName: proj ? proj.name : null,
    title,
    content,
    tags,
    sharedWith: [],
    isPinned: Boolean(body?.isPinned),
    isEncrypted,
    createdAt: now,
    updatedAt: now,
  };

  state.notes.unshift(note);
  return NextResponse.json(note, { status: 201 });
}

export async function handleDemoNoteById(
  method: "GET" | "PATCH" | "DELETE",
  session: SessionPayload,
  id: string,
  cookieWs?: string,
  body?: Record<string, unknown>,
) {
  const { state, activeWorkspaceId } = await resolveActiveDemoSandbox(
    session,
    cookieWs,
  );
  const idx = state.notes.findIndex(
    (n) => n._id === id && n.workspaceId === activeWorkspaceId,
  );
  if (idx === -1) {
    return NextResponse.json({ error: "Note not found" }, { status: 404 });
  }
  const note = state.notes[idx];

  if (method === "GET") {
    return NextResponse.json(note);
  }
  if (method === "DELETE") {
    state.notes.splice(idx, 1);
    return NextResponse.json({ message: "Note deleted" });
  }

  if (body) {
    if (typeof body.isEncrypted === "boolean") {
      note.isEncrypted = body.isEncrypted;
      if (body.isEncrypted) note.sharedWith = [];
    }
    if (typeof body.title === "string") {
      note.title = body.title.trim().slice(0, 200) || "Untitled Note";
    }
    if (typeof body.content === "string") {
      if (body.content.length > 500_000) {
        return NextResponse.json(
          { error: "Note content exceeds maximum length" },
          { status: 400 },
        );
      }
      if (note.isEncrypted) {
        if (body.content && !isE2eeEnvelope(body.content)) {
          return NextResponse.json(
            { error: "Encrypted notes require a valid E2EE ciphertext payload" },
            { status: 400 },
          );
        }
        note.content = body.content;
      } else {
        note.content = sanitizeNoteHtml(body.content);
      }
    }
    if (typeof body.isPinned === "boolean") {
      note.isPinned = body.isPinned;
    }
    if (body.projectId === null || body.projectId === "") {
      note.projectId = null;
      note.projectName = null;
    } else if (typeof body.projectId === "string") {
      const proj = state.projects.find(
        (p) => p._id === body.projectId && p.workspaceId === activeWorkspaceId,
      );
      if (proj) {
        note.projectId = proj._id;
        note.projectName = proj.name;
      }
    }
    if (Array.isArray(body.tags)) {
      note.tags = Array.from(
        new Set(
          body.tags
            .map((t) => (typeof t === "string" ? t.trim() : ""))
            .filter(Boolean),
        ),
      );
    }
    if (typeof body.shareWithEmail === "string" && body.shareWithEmail.trim()) {
      if (note.isEncrypted) {
        return NextResponse.json(
          {
            error:
              "Encrypted notes are private to your account and cannot be shared",
          },
          { status: 400 },
        );
      }
      const wsMembers = state.membersByWorkspace[activeWorkspaceId] || [];
      const target = wsMembers.find(
        (u) => u.email.toLowerCase() === String(body.shareWithEmail).trim().toLowerCase(),
      );
      if (!target) {
        return NextResponse.json(
          { error: `User not found in Workspace: ${body.shareWithEmail}` },
          { status: 404 },
        );
      }
      if (!note.sharedWith.includes(target._id) && target._id !== note.userId) {
        note.sharedWith.push(target._id);
      }
    }
    note.updatedAt = new Date().toISOString();
  }

  return NextResponse.json(note);
}

export async function handleDemoTasksGet(
  session: SessionPayload,
  cookieWs?: string,
  sourceNoteId?: string | null,
  projectId?: string | null,
) {
  const { state, activeWorkspaceId } = await resolveActiveDemoSandbox(
    session,
    cookieWs,
  );
  const tasks = state.tasks.filter(
    (t) =>
      t.workspaceId === activeWorkspaceId &&
      (!sourceNoteId || t.sourceNoteId === sourceNoteId) &&
      (!projectId || t.projectId === projectId),
  );
  return NextResponse.json(tasks);
}

export async function handleDemoTasksPost(
  session: SessionPayload,
  cookieWs: string | undefined,
  body: Record<string, unknown>,
) {
  const { state, activeWorkspaceId } = await resolveActiveDemoSandbox(
    session,
    cookieWs,
  );
  const title = typeof body?.title === "string" ? body.title.trim() : "";
  if (!title) {
    return NextResponse.json(
      { error: "Task title is required" },
      { status: 400 },
    );
  }

  const wsMembers = state.membersByWorkspace[activeWorkspaceId] || [];
  let assignee = wsMembers.find((u) => u._id === DEMO_USER_ID) || wsMembers[0];
  if (typeof body?.assignedTo === "string" && body.assignedTo) {
    const found = wsMembers.find((u) => u._id === body.assignedTo);
    if (!found) {
      return NextResponse.json(
        { error: "Tasks can only be delegated to users within the same Workspace" },
        { status: 403 },
      );
    }
    assignee = found;
  } else if (typeof body?.assignedToEmail === "string" && body.assignedToEmail.trim()) {
    const found = wsMembers.find(
      (u) =>
        u.email.toLowerCase() ===
        String(body.assignedToEmail).trim().toLowerCase(),
    );
    if (!found) {
      return NextResponse.json(
        { error: `No workspace member found with email ${body.assignedToEmail}` },
        { status: 404 },
      );
    }
    assignee = found;
  }

  const proj =
    typeof body?.projectId === "string"
      ? state.projects.find(
          (p) => p._id === body.projectId && p.workspaceId === activeWorkspaceId,
        )
      : undefined;
  const sourceNote =
    typeof body?.sourceNoteId === "string"
      ? state.notes.find(
          (n) =>
            n._id === body.sourceNoteId &&
            n.workspaceId === activeWorkspaceId &&
            !n.isEncrypted,
        )
      : undefined;

  const priority =
    body?.priority === "low" ||
    body?.priority === "high" ||
    body?.priority === "urgent"
      ? body.priority
      : "medium";
  const dueDate =
    typeof body?.dueDate === "string" && body.dueDate ? body.dueDate : null;

  const now = new Date().toISOString();
  const task: DemoTaskRecord = {
    _id: generateDemoObjectId(),
    workspaceId: activeWorkspaceId,
    title,
    description:
      typeof body?.description === "string" ? body.description.trim() : "",
    status: "todo",
    priority,
    dueDate,
    createdBy: DEMO_USER_ID,
    createdByName: DEMO_USER_NAME,
    assignedTo: assignee._id,
    assignedToName: assignee.name,
    assignedToEmail: assignee.email,
    projectId: proj ? proj._id : null,
    projectName: proj ? proj.name : null,
    sourceNoteId: sourceNote ? sourceNote._id : null,
    sourceNoteTitle: sourceNote ? sourceNote.title : null,
    createdAt: now,
    updatedAt: now,
  };

  state.tasks.unshift(task);
  return NextResponse.json(task, { status: 201 });
}

export async function handleDemoTaskById(
  method: "PATCH" | "DELETE",
  session: SessionPayload,
  id: string,
  cookieWs?: string,
  body?: Record<string, unknown>,
) {
  const { state, activeWorkspaceId } = await resolveActiveDemoSandbox(
    session,
    cookieWs,
  );
  const idx = state.tasks.findIndex(
    (t) => t._id === id && t.workspaceId === activeWorkspaceId,
  );
  if (idx === -1) {
    return NextResponse.json({ error: "Task not found" }, { status: 404 });
  }
  const task = state.tasks[idx];

  if (method === "DELETE") {
    state.tasks.splice(idx, 1);
    return NextResponse.json({ message: "Task deleted" });
  }

  if (body) {
    if (
      body.status === "todo" ||
      body.status === "in_progress" ||
      body.status === "in_review" ||
      body.status === "done"
    ) {
      task.status = body.status;
    }
    if (typeof body.title === "string" && body.title.trim()) {
      task.title = body.title.trim();
    }
    if (typeof body.description === "string") {
      task.description = body.description.trim();
    }
    if (
      body.priority === "low" ||
      body.priority === "medium" ||
      body.priority === "high" ||
      body.priority === "urgent"
    ) {
      task.priority = body.priority;
    }
    if (typeof body.assignedTo === "string" && body.assignedTo) {
      const wsMembers = state.membersByWorkspace[activeWorkspaceId] || [];
      const target = wsMembers.find((u) => u._id === body.assignedTo);
      if (target) {
        task.assignedTo = target._id;
        task.assignedToName = target.name;
        task.assignedToEmail = target.email;
      }
    }
    if (body.dueDate === null || body.dueDate === "") {
      task.dueDate = null;
    } else if (typeof body.dueDate === "string") {
      task.dueDate = body.dueDate;
    }
    task.updatedAt = new Date().toISOString();
  }

  return NextResponse.json(task);
}

export async function handleDemoWorkspacesPost(
  session: SessionPayload,
  body: Record<string, unknown>,
) {
  const { state } = await resolveActiveDemoSandbox(session);
  const name = typeof body?.name === "string" ? body.name.trim() : "";
  const description =
    typeof body?.description === "string" ? body.description.trim() : "";
  if (!name) {
    return NextResponse.json(
      { error: "Workspace name is required" },
      { status: 400 },
    );
  }

  const now = new Date().toISOString();
  const wsId = generateDemoObjectId();
  const ws = {
    _id: wsId,
    name,
    description,
    ownerId: DEMO_USER_ID,
    createdAt: now,
    updatedAt: now,
  };
  state.workspaces.push(ws);
  state.membersByWorkspace[wsId] = [
    {
      _id: DEMO_USER_ID,
      name: DEMO_USER_NAME,
      email: "alex.rivera@gire.dev",
      role: "super_user",
      workspaceId: null,
      createdAt: now,
    },
  ];
  state.activeWorkspaceId = wsId;

  const cookieStore = await cookies();
  cookieStore.set(WORKSPACE_COOKIE_NAME, wsId, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: 60 * 60 * 4,
    path: "/",
  });

  return NextResponse.json(ws, { status: 201 });
}

export async function handleDemoWorkspaceSwitch(
  session: SessionPayload,
  workspaceId: string,
) {
  const { state } = await resolveActiveDemoSandbox(session);
  const target = state.workspaces.find((w) => w._id === workspaceId);
  if (!target) {
    return NextResponse.json(
      { error: "Workspace not found or access denied" },
      { status: 403 },
    );
  }
  state.activeWorkspaceId = target._id;

  const cookieStore = await cookies();
  cookieStore.set(WORKSPACE_COOKIE_NAME, target._id, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: 60 * 60 * 4,
    path: "/",
  });

  return NextResponse.json({ activeWorkspace: target });
}

export async function handleDemoMembersPost(
  session: SessionPayload,
  cookieWs: string | undefined,
  body: Record<string, unknown>,
) {
  const { state, activeWorkspaceId } = await resolveActiveDemoSandbox(
    session,
    cookieWs,
  );
  const name = typeof body?.name === "string" ? body.name.trim() : "";
  const email =
    typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
  const password = typeof body?.password === "string" ? body.password : "";
  const targetWsId =
    typeof body?.workspaceId === "string" && body.workspaceId
      ? body.workspaceId
      : activeWorkspaceId;

  if (!state.workspaces.some((w) => w._id === targetWsId)) {
    return NextResponse.json({ error: "Workspace not found" }, { status: 404 });
  }
  if (!name || !email || password.length < 6) {
    return NextResponse.json(
      { error: "Name, valid email, and password (min 6 chars) are required" },
      { status: 400 },
    );
  }

  const allMembers = Object.values(state.membersByWorkspace).flat();
  if (allMembers.some((m) => m.email.toLowerCase() === email)) {
    return NextResponse.json(
      { error: "A user with this email already exists in the sandbox." },
      { status: 400 },
    );
  }

  const now = new Date().toISOString();
  const member = {
    _id: generateDemoObjectId(),
    name,
    email,
    role: "member" as const,
    workspaceId: targetWsId,
    createdAt: now,
  };
  if (!state.membersByWorkspace[targetWsId]) {
    state.membersByWorkspace[targetWsId] = [];
  }
  state.membersByWorkspace[targetWsId].push(member);

  return NextResponse.json(member, { status: 201 });
}

export async function handleDemoMembersDelete(
  session: SessionPayload,
  cookieWs: string | undefined,
  memberId: string,
) {
  const { state, activeWorkspaceId } = await resolveActiveDemoSandbox(
    session,
    cookieWs,
  );
  if (memberId === DEMO_USER_ID) {
    return NextResponse.json(
      { error: "Super User cannot delete their own owner account here" },
      { status: 400 },
    );
  }

  let removed = false;
  for (const wsId of Object.keys(state.membersByWorkspace)) {
    const before = state.membersByWorkspace[wsId].length;
    state.membersByWorkspace[wsId] = state.membersByWorkspace[wsId].filter(
      (m) => !(m._id === memberId && m.role === "member"),
    );
    if (state.membersByWorkspace[wsId].length < before) {
      removed = true;
    }
  }

  if (!removed && activeWorkspaceId) {
    return NextResponse.json(
      { error: "Member not found in your Workspaces" },
      { status: 404 },
    );
  }

  for (const p of state.projects) {
    p.members = p.members.filter((m) => m.userId !== memberId);
  }
  for (const n of state.notes) {
    n.sharedWith = n.sharedWith.filter((id) => id !== memberId);
  }

  return NextResponse.json({ message: "Member removed" });
}
