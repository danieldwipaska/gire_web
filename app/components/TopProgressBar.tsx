"use client";

import {
  NavigationObserver,
  TopProgressVisual,
  useNavigationState,
} from "./navigation/NavigationFeedback";

export default function TopProgressBar() {
  const { isNavigating, progress, setNavState } = useNavigationState();

  return (
    <>
      <NavigationObserver onStateChange={setNavState} />
      <TopProgressVisual visible={isNavigating} progress={progress} />
    </>
  );
}
