import { cookies } from "next/headers";
import { NextRequest, NextResponse } from "next/server";
import { verifyAuth, WORKSPACE_COOKIE_NAME } from "@/lib/auth";
import { DEMO_WS_OFFICE_ID } from "@/lib/demo/data";
import { isDemoSession, resetDemoSandbox } from "@/lib/demo/store";

export async function POST(req: NextRequest) {
  const session = await verifyAuth(req);
  if (!isDemoSession(session)) {
    return NextResponse.json(
      { error: "Demo session required" },
      { status: 403 },
    );
  }

  const state = await resetDemoSandbox(session?.demoId);
  const defaultWsId = state.workspaces[0]?._id || DEMO_WS_OFFICE_ID;

  const cookieStore = await cookies();
  cookieStore.set(WORKSPACE_COOKIE_NAME, defaultWsId, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: 60 * 60 * 4,
    path: "/",
  });

  return NextResponse.json({
    ok: true,
    message: "Demo sandbox reset to initial state",
    workspaceId: defaultWsId,
  });
}
