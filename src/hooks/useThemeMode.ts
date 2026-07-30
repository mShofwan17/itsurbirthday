"use client";

import { useCallback, useSyncExternalStore } from "react";

import type { BirthdayThemeMode } from "@/lib/themeStorage";
import {
  getThemeModeServerSnapshot,
  getThemeModeSnapshot,
  setStoredThemeMode,
  subscribeThemeMode,
} from "@/lib/themeStorage";

export type ThemeModeController = {
  readonly mode: BirthdayThemeMode;
  readonly setMode: (mode: BirthdayThemeMode) => void;
};

/**
 * Reads the persisted day/night choice and writes it back when it changes.
 *
 * Backed by an external store rather than `useState` + an effect, so the saved
 * value survives a refresh without the server and the first client render
 * disagreeing.
 */
export function useThemeMode(): ThemeModeController {
  const mode = useSyncExternalStore(
    subscribeThemeMode,
    getThemeModeSnapshot,
    getThemeModeServerSnapshot,
  );

  const setMode = useCallback((next: BirthdayThemeMode) => {
    setStoredThemeMode(next);
  }, []);

  return { mode, setMode };
}
