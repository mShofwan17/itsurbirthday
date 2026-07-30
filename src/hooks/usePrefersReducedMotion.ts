"use client";

import { useSyncExternalStore } from "react";

const QUERY = "(prefers-reduced-motion: reduce)";

const subscribe = (onStoreChange: () => void): (() => void) => {
  const media = window.matchMedia(QUERY);
  media.addEventListener("change", onStoreChange);
  return () => media.removeEventListener("change", onStoreChange);
};

const getSnapshot = (): boolean => window.matchMedia(QUERY).matches;

/** The server can't know the preference; `false` keeps hydration consistent. */
const getServerSnapshot = (): boolean => false;

/** Reads the OS "reduce motion" setting and re-renders when the user flips it. */
export function usePrefersReducedMotion(): boolean {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}
