import { describe, expect, it } from "vitest";
import { signToken, verifyToken } from "@/lib/auth";
import {
  DEMO_E2EE_PASSPHRASE,
  DEMO_USER_ID,
  DEMO_WS_FREELANCE_ID,
  DEMO_WS_OFFICE_ID,
} from "@/lib/demo/data";
import {
  handleDemoGitHubAction,
  handleDemoGitHubDetail,
  handleDemoNotesPost,
  handleDemoTasksPost,
} from "@/lib/demo/handlers";
import {
  deleteDemoSandbox,
  getDemoSandbox,
  isDemoSession,
  isDemoUserId,
  resetDemoSandbox,
} from "@/lib/demo/store";
import { decryptNoteContent, isE2eeEnvelope } from "@/lib/security/e2ee";

describe("interactive demo sandbox", () => {
  it("signs and verifies demo JWT sessions", async () => {
    const token = await signToken({
      id: DEMO_USER_ID,
      email: "alex.rivera@gire.dev",
      name: "Alex Rivera (Demo)",
      role: "super_user",
      isDemo: true,
      demoId: "sandbox-jwt-test",
    });

    const verified = await verifyToken(token);
    expect(verified).not.toBeNull();
    expect(isDemoSession(verified)).toBe(true);
    expect(isDemoUserId(verified?.id)).toBe(true);
    expect(verified?.demoId).toBe("sandbox-jwt-test");
  });

  it("isolates sandboxes per demoId and supports reset", async () => {
    const s1 = await getDemoSandbox("iso-a");
    const s2 = await getDemoSandbox("iso-b");

    const initialCountB = s2.notes.length;
    s1.notes.pop();

    expect(s1.notes.length).toBe(initialCountB - 1);
    expect(s2.notes.length).toBe(initialCountB);

    const resetS1 = await resetDemoSandbox("iso-a");
    expect(resetS1.notes.length).toBe(initialCountB);

    deleteDemoSandbox("iso-a");
    deleteDemoSandbox("iso-b");
  });

  it("seeds a real client-side E2EE note decryptable with the demo passphrase", async () => {
    const state = await getDemoSandbox("e2ee-check");
    const encryptedNote = state.notes.find((n) => n.isEncrypted);

    expect(encryptedNote).toBeDefined();
    expect(isE2eeEnvelope(encryptedNote!.content)).toBe(true);

    const plaintext = await decryptNoteContent(
      encryptedNote!.content,
      DEMO_E2EE_PASSPHRASE,
    );
    expect(plaintext).toContain("GITHUB_WEBHOOK_SECRET");
    await expect(
      decryptNoteContent(encryptedNote!.content, "wrong-passphrase"),
    ).rejects.toThrow(/Incorrect passphrase/i);

    deleteDemoSandbox("e2ee-check");
  });

  it("supports interactive GitHub PR detail, review, and merge in sandbox", async () => {
    const demoSession = {
      id: DEMO_USER_ID,
      email: "alex.rivera@gire.dev",
      name: "Alex Rivera (Demo)",
      role: "super_user",
      isDemo: true,
      demoId: "gh-action-test",
    };

    const detailRes = await handleDemoGitHubDetail(
      demoSession,
      "pr",
      "acme/edge-gateway",
      91,
    );
    const detailData = await detailRes.json();
    expect(detailRes.status).toBe(200);
    expect(detailData.files.length).toBeGreaterThan(0);

    const reviewRes = await handleDemoGitHubAction(demoSession, {
      kind: "pr",
      repo: "acme/edge-gateway",
      number: 91,
      action: "review",
      reviewEvent: "APPROVE",
      body: "Looks great in sandbox!",
    });
    expect(reviewRes.status).toBe(200);

    const mergeRes = await handleDemoGitHubAction(demoSession, {
      kind: "pr",
      repo: "acme/core-auth-api",
      number: 142,
      action: "merge",
      mergeMethod: "squash",
    });
    expect(mergeRes.status).toBe(200);

    const state = await getDemoSandbox("gh-action-test");
    const mergedPr = state.pullRequests.find((p) =>
      p.url.endsWith("/acme/core-auth-api/pull/142"),
    );
    expect(mergedPr?.state).toBe("closed");
    expect(mergedPr?.mergedAt).toBeTruthy();

    deleteDemoSandbox("gh-action-test");
  });

  it("sanitizes notes and enforces workspace isolation on task delegation in sandbox", async () => {
    const demoSession = {
      id: DEMO_USER_ID,
      email: "alex.rivera@gire.dev",
      name: "Alex Rivera (Demo)",
      role: "super_user",
      isDemo: true,
      demoId: "ws-isolation-test",
    };

    const noteRes = await handleDemoNotesPost(demoSession, DEMO_WS_OFFICE_ID, {
      title: "XSS Test Note",
      content: '<p>Safe</p><script>alert("xss")</script>',
      tags: ["demo"],
    });
    expect(noteRes.status).toBe(201);
    const noteBody = await noteRes.json();
    expect(noteBody.content).toContain("<p>Safe</p>");
    expect(noteBody.content).not.toContain("<script");

    // Elena belongs to Freelance Studio, not Acme Engineering
    const badTaskRes = await handleDemoTasksPost(demoSession, DEMO_WS_OFFICE_ID, {
      title: "Cross-workspace delegate attempt",
      assignedToEmail: "elena.rossi@studio.dev",
    });
    expect(badTaskRes.status).toBe(404);

    // Works in Freelance Studio
    const okTaskRes = await handleDemoTasksPost(
      demoSession,
      DEMO_WS_FREELANCE_ID,
      {
        title: "Valid workspace delegation",
        assignedToEmail: "elena.rossi@studio.dev",
        priority: "high",
      },
    );
    expect(okTaskRes.status).toBe(201);

    deleteDemoSandbox("ws-isolation-test");
  });
});
