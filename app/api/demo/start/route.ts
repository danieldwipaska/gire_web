import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { signToken, WORKSPACE_COOKIE_NAME } from "@/lib/auth";
import {
  DEMO_USER_EMAIL,
  DEMO_USER_ID,
  DEMO_USER_NAME,
  DEMO_WS_OFFICE_ID,
} from "@/lib/demo/data";
import {
  generateDemoSandboxId,
  getDemoSandbox,
} from "@/lib/demo/store";

export async function POST() {
  try {
    const demoId = generateDemoSandboxId();
    const state = await getDemoSandbox(demoId);
    const activeWorkspaceId = state.workspaces[0]?._id || DEMO_WS_OFFICE_ID;

    const token = await signToken({
      id: DEMO_USER_ID,
      email: DEMO_USER_EMAIL,
      name: `${DEMO_USER_NAME} (Demo)`,
      role: "super_user",
      isDemo: true,
      demoId,
    });

    const cookieStore = await cookies();
    cookieStore.set("token", token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: 60 * 60 * 4,
      path: "/",
    });
    cookieStore.set(WORKSPACE_COOKIE_NAME, activeWorkspaceId, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: 60 * 60 * 4,
      path: "/",
    });

    return NextResponse.json({
      ok: true,
      redirectTo: "/dashboard",
      workspaceId: activeWorkspaceId,
    });
  } catch (error) {
    console.error("POST /api/demo/start error:", error);
    return NextResponse.json(
      { error: "Failed to start interactive demo" },
      { status: 500 },
    );
  }
}
