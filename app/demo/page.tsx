"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { RefreshCw, Sparkles } from "lucide-react";
import TryDemoButton from "../components/buttons/TryDemoButton";

export default function DemoLauncherPage() {
  const [status, setStatus] = useState<"checking" | "launching" | "confirm" | "error">("checking");

  useEffect(() => {
    let cancelled = false;

    const init = async () => {
      try {
        const meRes = await fetch("/api/auth/me");
        if (meRes.ok) {
          const meData = await meRes.json();
          if (meData?.user && !meData.user.isDemo) {
            if (!cancelled) setStatus("confirm");
            return;
          }
          if (meData?.user?.isDemo) {
            window.location.assign("/dashboard");
            return;
          }
        }

        if (!cancelled) setStatus("launching");
        const startRes = await fetch("/api/demo/start", { method: "POST" });
        if (!startRes.ok) throw new Error("Failed to launch");
        const data = await startRes.json();
        window.location.assign(data.redirectTo || "/dashboard");
      } catch {
        if (!cancelled) setStatus("error");
      }
    };

    void init();
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div className="min-h-screen bg-canvas flex items-center justify-center px-4">
      <div className="max-w-md w-full bg-card border border-line rounded-3xl p-8 text-center shadow-[0_12px_40px_rgba(28,28,31,0.08)] space-y-5">
        <div className="w-12 h-12 rounded-2xl bg-brand-violet/12 border border-brand-violet/25 flex items-center justify-center mx-auto">
          {status === "checking" || status === "launching" ? (
            <RefreshCw className="w-5 h-5 text-brand-violet animate-spin" />
          ) : (
            <Sparkles className="w-5 h-5 text-brand-violet" />
          )}
        </div>

        {status === "confirm" ? (
          <>
            <h1 className="text-xl font-bold text-ink">
              You are already signed in
            </h1>
            <p className="text-sm text-ink-muted">
              Switching to the Interactive Demo Sandbox will sign out your current session.
            </p>
            <div className="flex flex-col gap-2.5 pt-2">
              <TryDemoButton label="Switch to Demo Sandbox" className="w-full" />
              <Link
                href="/dashboard"
                className="px-6 py-2.5 rounded-full bg-highlight border border-line text-sm font-semibold text-ink hover:bg-white transition-colors"
              >
                Return to My Dashboard
              </Link>
            </div>
          </>
        ) : status === "error" ? (
          <>
            <h1 className="text-xl font-bold text-ink">Could not start demo</h1>
            <p className="text-sm text-ink-muted">
              Please try launching the interactive sandbox again.
            </p>
            <TryDemoButton label="Retry Demo Launch" className="w-full" />
          </>
        ) : (
          <>
            <h1 className="text-xl font-bold text-ink">
              Preparing Interactive Sandbox...
            </h1>
            <p className="text-sm text-ink-muted">
              Seeding sample GitHub PRs, multi-tenant workspaces, and an E2EE vault note.
            </p>
          </>
        )}
      </div>
    </div>
  );
}
