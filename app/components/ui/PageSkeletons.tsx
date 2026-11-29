import React from "react";

function SkeletonBar({ className }: { className: string }) {
  return (
    <div
      className={`rounded-xl bg-canvas animate-pulse ${className}`}
      aria-hidden="true"
    />
  );
}

function HeaderSkeleton({ withControls = 2 }: { withControls?: number }) {
  return (
    <div className="flex flex-col md:flex-row gap-4 justify-between items-start md:items-center">
      <div className="space-y-2">
        <SkeletonBar className="h-7 w-56 rounded-2xl bg-card border border-line/60" />
        <SkeletonBar className="h-4 w-80 max-w-full bg-card border border-line/60" />
      </div>
      {withControls > 0 && (
        <div className="flex flex-wrap items-center gap-2.5">
          {Array.from({ length: withControls }).map((_, i) => (
            <SkeletonBar
              key={i}
              className="h-9 w-28 rounded-full bg-card border border-line"
            />
          ))}
        </div>
      )}
    </div>
  );
}

function KpiGridSkeleton({ count = 4 }: { count?: number }) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5">
      {Array.from({ length: count }).map((_, i) => (
        <div
          key={i}
          className="bg-card border border-line rounded-2xl p-5 space-y-3 shadow-[0_2px_10px_rgba(28,28,31,0.04)]"
        >
          <div className="flex items-start justify-between">
            <div className="space-y-2.5">
              <SkeletonBar className="h-3 w-24" />
              <SkeletonBar className="h-8 w-16 rounded-2xl" />
            </div>
            <SkeletonBar className="w-10 h-10 rounded-2xl" />
          </div>
          <SkeletonBar className="h-3 w-40" />
        </div>
      ))}
    </div>
  );
}

function PanelSkeleton({
  rows = 4,
  heightClass = "h-16",
}: {
  rows?: number;
  heightClass?: string;
}) {
  return (
    <div className="bg-card border border-line rounded-3xl p-5 space-y-4 shadow-[0_2px_12px_rgba(28,28,31,0.04)]">
      <div className="flex items-center justify-between pb-3 border-b border-line">
        <SkeletonBar className="h-5 w-40" />
        <SkeletonBar className="h-6 w-20 rounded-full" />
      </div>
      <div className="space-y-2.5">
        {Array.from({ length: rows }).map((_, i) => (
          <div
            key={i}
            className={`${heightClass} rounded-2xl bg-highlight border border-line/70 animate-pulse`}
          />
        ))}
      </div>
    </div>
  );
}

export function DashboardSkeleton() {
  return (
    <div className="min-h-screen container space-y-6">
      <HeaderSkeleton withControls={3} />
      <KpiGridSkeleton count={4} />
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {[0, 1].map((card) => (
          <div
            key={card}
            className="bg-card border border-line rounded-3xl p-5 space-y-4 shadow-[0_2px_12px_rgba(28,28,31,0.04)]"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <SkeletonBar className="w-10 h-10 rounded-2xl" />
                <div className="space-y-1.5">
                  <SkeletonBar className="h-4 w-32" />
                  <SkeletonBar className="h-3 w-24" />
                </div>
              </div>
              <SkeletonBar className="h-4 w-28" />
            </div>
            <div className="grid grid-cols-4 gap-2.5">
              {[0, 1, 2, 3].map((stat) => (
                <div
                  key={stat}
                  className="bg-highlight border border-line rounded-2xl py-3 px-2 flex flex-col items-center gap-1.5 animate-pulse"
                >
                  <SkeletonBar className="h-5 w-8" />
                  <SkeletonBar className="h-3 w-12" />
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <PanelSkeleton rows={3} heightClass="h-20" />
        <PanelSkeleton rows={3} heightClass="h-20" />
      </div>
    </div>
  );
}

export function IssuesPRsSkeleton() {
  return (
    <div className="min-h-screen container space-y-6">
      <HeaderSkeleton withControls={2} />
      <KpiGridSkeleton count={4} />
      <div className="flex items-center gap-2">
        {[0, 1, 2].map((i) => (
          <SkeletonBar
            key={i}
            className="h-9 w-24 rounded-full bg-card border border-line"
          />
        ))}
      </div>
      <div className="grid grid-cols-1 md:grid-cols-5 gap-6">
        <div className="md:col-span-3">
          <PanelSkeleton rows={4} heightClass="h-20" />
        </div>
        <div className="md:col-span-2">
          <PanelSkeleton rows={4} heightClass="h-20" />
        </div>
      </div>
    </div>
  );
}

export function AnalysisSkeleton() {
  return (
    <div className="min-h-screen container space-y-6">
      <HeaderSkeleton withControls={3} />
      <KpiGridSkeleton count={4} />
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {[0, 1, 2, 3].map((i) => (
          <div
            key={i}
            className="bg-card border border-line rounded-3xl p-5 space-y-4 shadow-[0_2px_12px_rgba(28,28,31,0.04)]"
          >
            <div className="pb-3 border-b border-line">
              <SkeletonBar className="h-5 w-48" />
            </div>
            <div className="h-64 rounded-2xl bg-highlight border border-line/70 animate-pulse" />
          </div>
        ))}
      </div>
    </div>
  );
}

export function ActivitySkeleton() {
  return (
    <div className="min-h-screen container space-y-6">
      <HeaderSkeleton withControls={3} />
      <KpiGridSkeleton count={4} />
      <div className="bg-card border border-line rounded-3xl p-4 h-24 animate-pulse" />
      <div className="space-y-4">
        <PanelSkeleton rows={5} heightClass="h-18" />
      </div>
    </div>
  );
}

export function ProjectsSkeleton() {
  return (
    <div className="min-h-screen container space-y-6">
      <HeaderSkeleton withControls={2} />
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {[0, 1, 2].map((i) => (
          <div
            key={i}
            className="bg-card border border-line rounded-2xl p-4 h-20 animate-pulse"
          />
        ))}
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <div
            key={i}
            className="bg-card border border-line rounded-3xl p-5 h-52 space-y-3 animate-pulse"
          >
            <div className="flex justify-between">
              <SkeletonBar className="h-5 w-36" />
              <SkeletonBar className="h-5 w-16 rounded-full" />
            </div>
            <SkeletonBar className="h-4 w-full" />
            <SkeletonBar className="h-4 w-2/3" />
          </div>
        ))}
      </div>
    </div>
  );
}

export function ProjectDetailSkeleton() {
  return (
    <div className="min-h-screen container space-y-6">
      <SkeletonBar className="h-4 w-36 bg-card border border-line/60" />
      <div className="bg-card border border-line rounded-3xl p-6 h-36 animate-pulse" />
      <div className="flex items-center gap-2">
        {[0, 1, 2, 3].map((i) => (
          <SkeletonBar
            key={i}
            className="h-9 w-24 rounded-full bg-card border border-line"
          />
        ))}
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <PanelSkeleton rows={4} heightClass="h-16" />
        <PanelSkeleton rows={4} heightClass="h-16" />
      </div>
    </div>
  );
}

export function NotesSkeleton() {
  return (
    <div className="min-h-screen container space-y-5">
      <HeaderSkeleton withControls={3} />
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-4 xl:col-span-3">
          <PanelSkeleton rows={5} heightClass="h-16" />
        </div>
        <div className="lg:col-span-8 xl:col-span-9">
          <div className="bg-card border border-line rounded-3xl p-6 h-[520px] space-y-4 animate-pulse">
            <SkeletonBar className="h-8 w-64" />
            <SkeletonBar className="h-4 w-48" />
            <div className="h-96 rounded-2xl bg-highlight border border-line/70" />
          </div>
        </div>
      </div>
    </div>
  );
}

export function WorkspacesSkeleton() {
  return (
    <div className="min-h-screen container space-y-6">
      <HeaderSkeleton withControls={1} />
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <PanelSkeleton rows={3} heightClass="h-16" />
        <PanelSkeleton rows={4} heightClass="h-14" />
      </div>
    </div>
  );
}

