import { birthdayConfig } from "@/config/birthday";

import { clearPuzzleProgress } from "./puzzleStorage";
import { clearQuizResult } from "./quizStorage";

/**
 * Every key this app owns that holds *gameplay progress*.
 *
 * The day/night preference is deliberately absent: it is a display choice, not
 * progress, and survives a restart. Static configuration (the name, the copy,
 * the asset paths, the quiz and puzzle definitions) lives in source and is never
 * storage-backed, so there is nothing there to clear either.
 */
export const GAMEPLAY_STORAGE_KEYS: readonly string[] = [
  birthdayConfig.quiz.storageKey,
  birthdayConfig.puzzle.storageKey,
];

/**
 * Clears all saved gameplay progress in one place, so no component has to know
 * which keys exist.
 *
 * This only touches this application's own `localStorage` entries — it does not
 * and cannot clear the browser's HTTP cache, service workers, or cookies.
 */
export const resetGameProgress = (): void => {
  // Routed through the storage modules so each one keeps owning its own key.
  clearQuizResult();
  clearPuzzleProgress();

  if (typeof window === "undefined") {
    return;
  }

  // Belt and braces: anything added to the list above that has no dedicated
  // clear function still gets removed.
  for (const key of GAMEPLAY_STORAGE_KEYS) {
    try {
      window.localStorage.removeItem(key);
    } catch {
      // Unavailable storage; the in-memory reset still happens.
    }
  }
};
