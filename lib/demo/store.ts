import crypto from "crypto";
import { cookies } from "next/headers";
import { getSession, SessionPayload, WORKSPACE_COOKIE_NAME } from "@/lib/auth";
import {
  createInitialDemoState,
  DEMO_USER_ID,
  DemoSandboxState,
  makeDetailKey,
} from "./data";
import { IGitHubDetail } from "@/lib/types";

const MAX_DEMO_SESSIONS = 200;
const DEMO_SESSION_TTL_MS = 2 * 60 * 60 * 1000;

interface DemoStoreEntry {
  state: DemoSandboxState;
  lastAccessedAt: number;
}

declare global {
  var __gireDemoSandboxStore: Map<string, DemoStoreEntry> | undefined;
}

function getStore(): Map<string, DemoStoreEntry> {
  if (!globalThis.__gireDemoSandboxStore) {
    globalThis.__gireDemoSandboxStore = new Map<string, DemoStoreEntry>();
  }
  return globalThis.__gireDemoSandboxStore;
}

function pruneExpiredSessions(store: Map<string, DemoStoreEntry>) {
  const now = Date.now();
  for (const [id, entry] of store.entries()) {
    if (now - entry.lastAccessedAt > DEMO_SESSION_TTL_MS) {
      store.delete(id);
    }
  }
  while (store.size >= MAX_DEMO_SESSIONS) {
    const oldestKey = store.keys().next().value;
    if (oldestKey === undefined) break;
    store.delete(oldestKey);
  }
}

export function isDemoUserId(userId?: string | null): boolean {
  return userId === DEMO_USER_ID;
}

export function isDemoSession(session?: SessionPayload | null): boolean {
  return Boolean(session?.isDemo || session?.id === DEMO_USER_ID);
}

export function generateDemoSandboxId(): string {
  return crypto.randomUUID();
}

export function generateDemoObjectId(): string {
  return crypto.randomBytes(12).toString("hex");
}

export async function getDemoSandbox(
  demoId?: string | null,
): Promise<DemoSandboxState> {
  const key = demoId && typeof demoId === "string" ? demoId : "default";
  const store = getStore();
  const existing = store.get(key);
  if (existing && Date.now() - existing.lastAccessedAt <= DEMO_SESSION_TTL_MS) {
    existing.lastAccessedAt = Date.now();
    // Refresh LRU position
    store.delete(key);
    store.set(key, existing);
    return existing.state;
  }

  pruneExpiredSessions(store);
  const state = await createInitialDemoState();
  store.set(key, { state, lastAccessedAt: Date.now() });
  return state;
}

export async function resetDemoSandbox(
  demoId?: string | null,
): Promise<DemoSandboxState> {
  const key = demoId && typeof demoId === "string" ? demoId : "default";
  const store = getStore();
  pruneExpiredSessions(store);
  const state = await createInitialDemoState();
  store.set(key, { state, lastAccessedAt: Date.now() });
  return state;
}

export function deleteDemoSandbox(demoId?: string | null): void {
  if (!demoId) return;
  getStore().delete(demoId);
}

export async function resolveActiveDemoSandbox(
  session?: SessionPayload | null,
  cookieWorkspaceId?: string,
): Promise<{ state: DemoSandboxState; demoId: string; activeWorkspaceId: string }> {
  const resolvedSession = session ?? (await getSession());
  const demoId =
    typeof resolvedSession?.demoId === "string" && resolvedSession.demoId
      ? resolvedSession.demoId
      : "default";
  const state = await getDemoSandbox(demoId);

  let wsId = cookieWorkspaceId;
  if (!wsId) {
    try {
      const cookieStore = await cookies();
      wsId = cookieStore.get(WORKSPACE_COOKIE_NAME)?.value;
    } catch {
      wsId = undefined;
    }
  }

  const matchedWs = state.workspaces.find((w) => w._id === wsId);
  const activeWorkspaceId = matchedWs
    ? matchedWs._id
    : state.activeWorkspaceId || state.workspaces[0]._id;

  return { state, demoId, activeWorkspaceId };
}

export function getDemoGitHubDetail(
  state: DemoSandboxState,
  kind: "pr" | "issue",
  repo: string,
  number: number,
): IGitHubDetail {
  const key = makeDetailKey(kind, repo, number);
  const found = state.githubDetails[key];
  if (found) {
    return found;
  }

  // Fallback builder for PRs/Issues without explicit rich fixture
  const targetUrl = `https://github.com/${repo}/${kind === "pr" ? "pull" : "issues"}/${number}`;
  if (kind === "pr") {
    const pr = state.pullRequests.find(
      (p) =>
        p.repoName.toLowerCase() === repo.toLowerCase() &&
        p.url.toLowerCase() === targetUrl.toLowerCase(),
    );
    const created: IGitHubDetail = {
      kind: "pr",
      repo,
      number,
      title: pr?.title || `Pull Request #${number}`,
      body: "Interactive sandbox preview for this Pull Request. You can post comments, submit reviews, or merge directly in demo mode.",
      state: pr?.state || "open",
      merged: Boolean(pr?.mergedAt),
      draft: false,
      url: targetUrl,
      author: pr?.author || "alex-acme",
      createdAt: String(pr?.githubCreatedAt || pr?.updatedAt || new Date().toISOString()),
      updatedAt: String(pr?.updatedAt || new Date().toISOString()),
      mergedAt: pr?.mergedAt ? String(pr.mergedAt) : null,
      closedAt: pr?.closedAt ? String(pr.closedAt) : null,
      labels: [{ name: "sandbox", color: "7c3aed" }],
      assignees: pr?.assignee ? [pr.assignee] : [],
      requestedReviewers: pr?.reviewRequested ? ["alex-acme"] : [],
      headBranch: "feature/demo-preview",
      baseBranch: "main",
      additions: pr?.additions || 42,
      deletions: pr?.deletions || 12,
      changedFiles: pr?.changedFiles || 2,
      mergeable: true,
      mergeableState: "clean",
      checks: [
        { id: number * 10 + 1, name: "Typecheck & Lint", status: "completed", conclusion: "success" },
        { id: number * 10 + 2, name: "Unit Tests", status: "completed", conclusion: "success" },
      ],
      comments: [],
      files: [
        {
          filename: "src/index.ts",
          status: "modified",
          additions: pr?.additions || 42,
          deletions: pr?.deletions || 12,
          changes: (pr?.additions || 42) + (pr?.deletions || 12),
          patch: [
            "@@ -10,4 +10,7 @@ export function run() {",
            "-  return legacySync();",
            "+  return streamingSync({",
            "+    sandbox: true,",
            "+  });",
            " }",
          ].join("\n"),
        },
      ],
    };
    state.githubDetails[key] = created;
    return created;
  }

  const issue = state.issues.find(
    (i) =>
      i.repoName.toLowerCase() === repo.toLowerCase() &&
      i.url.toLowerCase() === targetUrl.toLowerCase(),
  );
  const createdIssue: IGitHubDetail = {
    kind: "issue",
    repo,
    number,
    title: issue?.title || `Issue #${number}`,
    body: "Interactive sandbox preview for this Issue. Post comments, close, or reopen it without touching GitHub.",
    state: issue?.state || "open",
    merged: false,
    url: targetUrl,
    author: issue?.author || "alex-acme",
    createdAt: String(issue?.githubCreatedAt || issue?.updatedAt || new Date().toISOString()),
    updatedAt: String(issue?.updatedAt || new Date().toISOString()),
    closedAt: issue?.closedAt ? String(issue.closedAt) : null,
    labels: [{ name: "sandbox", color: "0ea5e9" }],
    assignees: issue?.assignees || (issue?.assignee ? [issue.assignee] : []),
    comments: [],
  };
  state.githubDetails[key] = createdIssue;
  return createdIssue;
}
