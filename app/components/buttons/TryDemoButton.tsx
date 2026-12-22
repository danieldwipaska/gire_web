"use client";

import { useState } from "react";
import { Play, RefreshCw } from "lucide-react";

interface TryDemoButtonProps {
  label?: string;
  variant?: "primary" | "secondary" | "compact";
  className?: string;
}

export default function TryDemoButton({
  label = "Try Live Demo",
  variant = "primary",
  className = "",
}: TryDemoButtonProps) {
  const [loading, setLoading] = useState(false);

  const handleStartDemo = async () => {
    if (loading) return;
    setLoading(true);
    try {
      const res = await fetch("/api/demo/start", { method: "POST" });
      if (!res.ok) {
        throw new Error("Failed to start demo");
      }
      const data = await res.json();
      window.location.assign(data.redirectTo || "/dashboard");
    } catch (err) {
      console.error("Failed to launch demo:", err);
      setLoading(false);
    }
  };

  const baseStyles =
    variant === "compact"
      ? "px-4 py-2 rounded-full text-xs sm:text-sm font-semibold bg-brand-violet/10 hover:bg-brand-violet/20 text-brand-violet border border-brand-violet/25 inline-flex items-center gap-1.5 transition-all cursor-pointer disabled:opacity-60"
      : variant === "secondary"
        ? "bg-card hover:bg-highlight border border-line text-ink px-7 py-3 rounded-full text-sm sm:text-base font-semibold transition-all shadow-[0_2px_10px_rgba(28,28,31,0.05)] hover:-translate-y-0.5 inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
        : "group bg-ink hover:bg-ink-hover text-white px-7 py-3 rounded-full text-sm sm:text-base font-semibold transition-all shadow-[0_10px_24px_rgba(28,28,31,0.18)] inline-flex items-center justify-center gap-2 hover:-translate-y-0.5 active:scale-[0.98] cursor-pointer disabled:opacity-60";

  return (
    <button
      type="button"
      onClick={handleStartDemo}
      disabled={loading}
      className={`${baseStyles} ${className}`}
    >
      {loading ? (
        <>
          <RefreshCw className="w-4 h-4 animate-spin" />
          <span>Launching Sandbox...</span>
        </>
      ) : (
        <>
          <Play className="w-3.5 h-3.5 fill-current" />
          <span>{label}</span>
        </>
      )}
    </button>
  );
}
