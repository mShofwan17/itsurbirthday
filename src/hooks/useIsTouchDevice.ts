"use client";

import { useSyncExternalStore } from "react";

/** Coarse pointer without hover: a phone or tablet rather than a mouse. */
const QUERY = "(hover: none) and (pointer: coarse)";

const subscribe = (onStoreChange: () => void): (() => void) => {
  const media = window.matchMedia(QUERY);
  media.addEventListener("change", onStoreChange);
  return () => media.removeEventListener("change", onStoreChange);
};

const getSnapshot = (): boolean => window.matchMedia(QUERY).matches;

/** The server can't know the device; `false` keeps hydration consistent. */
const getServerSnapshot = (): boolean => false;

export function useIsTouchDevice(): boolean {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}
