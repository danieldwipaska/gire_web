import { cookies } from "next/headers";
import { NextRequest, NextResponse } from "next/server";
import { verifyAuth, WORKSPACE_COOKIE_NAME } from "@/lib/auth";
import { deleteDemoSandbox, isDemoSession } from "@/lib/demo/store";

export async function POST(req: NextRequest) {
  const session = await verifyAuth(req);
  if (isDemoSession(session) && session?.demoId) {
    deleteDemoSandbox(session.demoId);
  }

  const cookieStore = await cookies();
  cookieStore.delete("token");
  cookieStore.delete(WORKSPACE_COOKIE_NAME);

  return NextResponse.json({ ok: true });
}
