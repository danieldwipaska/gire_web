import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  mockGetAuthenticated,
  mockPaginate,
  mockPullGet,
  mockPullListReviews,
  mockOctokitRequest,
  mockIntegrationSyncIndexes,
  mockIntegrationFindOne,
  mockIntegrationFindByIdAndUpdate,
  mockIssueSyncIndexes,
  mockIssueFind,
  mockIssueFindOneAndUpdate,
  mockPrSyncIndexes,
  mockPrFind,
  mockPrFindOneAndUpdate,
  mockActivitySyncIndexes,
  mockActivityFindOneAndUpdate,
} = vi.hoisted(() => ({
  mockGetAuthenticated: vi.fn(),
  mockPaginate: vi.fn(),
  mockPullGet: vi.fn(),
  mockPullListReviews: vi.fn(),
  mockOctokitRequest: vi.fn(),
  mockIntegrationSyncIndexes: vi.fn(),
  mockIntegrationFindOne: vi.fn(),
  mockIntegrationFindByIdAndUpdate: vi.fn(),
  mockIssueSyncIndexes: vi.fn(),
  mockIssueFind: vi.fn(),
  mockIssueFindOneAndUpdate: vi.fn(),
  mockPrSyncIndexes: vi.fn(),
  mockPrFind: vi.fn(),
  mockPrFindOneAndUpdate: vi.fn(),
  mockActivitySyncIndexes: vi.fn(),
  mockActivityFindOneAndUpdate: vi.fn(),
}));

vi.mock("octokit", () => ({
  Octokit: class MockOctokit {
    rest = {
      users: { getAuthenticated: mockGetAuthenticated },
      issues: { list: "issues.list" },
      search: { issuesAndPullRequests: "search.issuesAndPullRequests" },
      pulls: { get: mockPullGet, listReviews: mockPullListReviews },
    };
    paginate = mockPaginate;
    request = mockOctokitRequest;
  },
}));

vi.mock("@/models/Integration", () => ({
  default: {
    syncIndexes: mockIntegrationSyncIndexes,
    findOne: mockIntegrationFindOne,
    findByIdAndUpdate: mockIntegrationFindByIdAndUpdate,
  },
}));

vi.mock("@/models/Issue", () => ({
  default: {
    syncIndexes: mockIssueSyncIndexes,
    find: mockIssueFind,
    findOneAndUpdate: mockIssueFindOneAndUpdate,
  },
}));

vi.mock("@/models/PullRequest", () => ({
  default: {
    syncIndexes: mockPrSyncIndexes,
    find: mockPrFind,
    findOneAndUpdate: mockPrFindOneAndUpdate,
  },
}));

vi.mock("@/models/ActivityEvent", () => ({
  default: {
    syncIndexes: mockActivitySyncIndexes,
    findOneAndUpdate: mockActivityFindOneAndUpdate,
  },
}));

import { syncGitHubData } from "@/lib/github/sync";

describe("GitHub sync progress reporting", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockIntegrationSyncIndexes.mockResolvedValue(undefined);
    mockIssueSyncIndexes.mockResolvedValue(undefined);
    mockPrSyncIndexes.mockResolvedValue(undefined);
    mockActivitySyncIndexes.mockResolvedValue(undefined);
    mockIntegrationFindOne.mockResolvedValue({
      _id: "int-1",
      lastSync: new Date(),
      lastFullSync: new Date(),
    });
    mockIntegrationFindByIdAndUpdate.mockResolvedValue(undefined);
    mockGetAuthenticated.mockResolvedValue({ data: { login: "alice" } });
    mockIssueFind.mockReturnValue({
      select: () => ({ lean: async () => [] }),
    });
    mockPrFind.mockReturnValue({
      select: () => ({ lean: async () => [] }),
    });
    mockIssueFindOneAndUpdate.mockResolvedValue(undefined);
    mockPrFindOneAndUpdate.mockResolvedValue(undefined);
    mockActivityFindOneAndUpdate.mockResolvedValue(undefined);
  });

  it("emits monotonically increasing progress across all sync stages ending at 100%", async () => {
    mockPaginate
      .mockResolvedValueOnce([
        {
          id: 1,
          title: "Fix bug",
          state: "open",
          html_url: "https://github.com/org/repo/issues/1",
          repository: { full_name: "org/repo" },
          user: { login: "alice" },
          assignees: [{ login: "alice" }],
          created_at: "2026-01-01T00:00:00Z",
          updated_at: "2026-01-02T00:00:00Z",
        },
      ])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([
        {
          id: 10,
          number: 42,
          repository_url: "https://api.github.com/repos/org/repo",
        },
      ])
      .mockResolvedValueOnce([]);

    mockPullGet.mockResolvedValue({
      data: {
        title: "Add feature",
        state: "open",
        additions: 10,
        deletions: 2,
        changed_files: 1,
        comments: 0,
        review_comments: 0,
        html_url: "https://github.com/org/repo/pull/42",
        created_at: "2026-01-01T00:00:00Z",
        updated_at: "2026-01-02T00:00:00Z",
        user: { login: "alice" },
        requested_reviewers: [],
      },
    });

    mockOctokitRequest.mockResolvedValueOnce({
      data: Array.from({ length: 25 }, (_, i) => ({
        id: `ev-${i}`,
        type: "PushEvent",
        created_at: "2026-01-02T00:00:00Z",
        repo: { name: "org/repo" },
        actor: { login: "alice" },
        payload: { ref: "refs/heads/main", size: 1, head: `sha-${i}` },
      })),
    });

    const updates: Array<{ progress: number; message: string }> = [];
    await syncGitHubData("user-1", "token", async (progress, message) => {
      updates.push({ progress, message });
    });

    expect(updates.length).toBeGreaterThanOrEqual(8);
    expect(updates[0].progress).toBeLessThan(10);
    expect(updates[updates.length - 1]).toEqual({
      progress: 100,
      message: "Sync complete!",
    });

    // Every step must be strictly non-decreasing and bounded 0..100
    for (let i = 1; i < updates.length; i++) {
      expect(updates[i].progress).toBeGreaterThanOrEqual(updates[i - 1].progress);
      expect(updates[i].progress).toBeLessThanOrEqual(100);
    }

    // Must report intermediate activity timeline progress instead of stalling at 92%
    const activityUpdates = updates.filter((u) =>
      u.message.toLowerCase().includes("activity"),
    );
    expect(activityUpdates.length).toBeGreaterThanOrEqual(3);
  });
});

