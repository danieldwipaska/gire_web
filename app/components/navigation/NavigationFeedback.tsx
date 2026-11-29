"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";

const NAV_START_EVENT = "gire:nav-start";

export function dispatchNavigationStart() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(NAV_START_EVENT));
  }
}

export function NavigationObserver({
  onStateChange,
}: {
  onStateChange: (state: { visible: boolean; progress: number }) => void;
}) {
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const visibleRef = useRef(false);
  const timerRef = useRef<NodeJS.Timeout | null>(null);
  const midTimerRef = useRef<NodeJS.Timeout | null>(null);
  const safetyTimerRef = useRef<NodeJS.Timeout | null>(null);
  const finishTimerRef = useRef<NodeJS.Timeout | null>(null);
  const resetTimerRef = useRef<NodeJS.Timeout | null>(null);
  const onChangeRef = useRef(onStateChange);

  useEffect(() => {
    onChangeRef.current = onStateChange;
  }, [onStateChange]);

  const clearPendingTimers = useCallback(() => {
    if (timerRef.current) clearTimeout(timerRef.current);
    if (midTimerRef.current) clearTimeout(midTimerRef.current);
    if (safetyTimerRef.current) clearTimeout(safetyTimerRef.current);
    if (finishTimerRef.current) clearTimeout(finishTimerRef.current);
    if (resetTimerRef.current) clearTimeout(resetTimerRef.current);
  }, []);

  const beginNavigation = useCallback(() => {
    clearPendingTimers();
    visibleRef.current = true;
    onChangeRef.current({ visible: true, progress: 28 });

    timerRef.current = setTimeout(() => {
      onChangeRef.current({ visible: true, progress: 64 });
    }, 140);

    midTimerRef.current = setTimeout(() => {
      onChangeRef.current({ visible: true, progress: 86 });
    }, 900);

    safetyTimerRef.current = setTimeout(() => {
      if (!visibleRef.current) return;
      visibleRef.current = false;
      onChangeRef.current({ visible: false, progress: 0 });
    }, 15000);
  }, [clearPendingTimers]);

  // Complete navigation whenever pathname or searchParams resolves
  useEffect(() => {
    if (!visibleRef.current) return;
    clearPendingTimers();

    const completeTimer = setTimeout(() => {
      onChangeRef.current({ visible: true, progress: 100 });
      finishTimerRef.current = setTimeout(() => {
        visibleRef.current = false;
        onChangeRef.current({ visible: false, progress: 0 });
      }, 180);
    }, 0);

    return () => {
      clearTimeout(completeTimer);
      if (finishTimerRef.current) clearTimeout(finishTimerRef.current);
    };
  }, [pathname, searchParams, clearPendingTimers]);

  useEffect(() => {
    const handleLinkClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0) return;
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;

      const target = (e.target as HTMLElement | null)?.closest("a");
      if (!target) return;

      const href = target.getAttribute("href");
      if (
        !href ||
        href.startsWith("#") ||
        href.startsWith("javascript:") ||
        href.startsWith("mailto:") ||
        href.startsWith("tel:") ||
        target.target === "_blank" ||
        target.hasAttribute("download")
      ) {
        return;
      }

      const targetUrl = new URL(href, window.location.href);
      const currentUrl = new URL(window.location.href);

      if (
        targetUrl.origin === currentUrl.origin &&
        (targetUrl.pathname !== currentUrl.pathname ||
          targetUrl.search !== currentUrl.search)
      ) {
        beginNavigation();
      }
    };

    const handleCustomStart = () => {
      beginNavigation();
    };

    document.addEventListener("click", handleLinkClick);
    window.addEventListener(NAV_START_EVENT, handleCustomStart);

    return () => {
      document.removeEventListener("click", handleLinkClick);
      window.removeEventListener(NAV_START_EVENT, handleCustomStart);
      clearPendingTimers();
    };
  }, [beginNavigation, clearPendingTimers]);

  return null;
}

export function TopProgressVisual({
  visible,
  progress,
}: {
  visible: boolean;
  progress: number;
}) {
  if (!visible && progress === 0) return null;

  return (
    <div
      className="fixed top-0 left-0 right-0 h-[3px] z-[100] pointer-events-none transition-all duration-300 ease-out"
      style={{
        width: `${progress}%`,
        opacity: visible ? 1 : 0,
        background:
          "linear-gradient(90deg, var(--ui-violet), var(--ui-blue), var(--ui-mint), var(--ui-orchid))",
        boxShadow: "0 0 12px rgba(84, 50, 238, 0.45)",
      }}
    />
  );
}

export function useNavigationState() {
  const [navState, setNavState] = useState({ visible: false, progress: 0 });
  return {
    isNavigating: navState.visible,
    progress: navState.progress,
    setNavState,
  };
}

