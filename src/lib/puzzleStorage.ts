import { birthdayConfig } from "@/config/birthday";

import type { PuzzleDifficulty, PuzzleImageSource } from "./puzzle";

/**
 * What survives a refresh: whether Checkpoint 2 is done, and a note of how it
 * was played. Deliberately *not* the image — no file, no object URL, no base64.
 * A custom photo never leaves the tab it was chosen in.
 */
export type BirthdayPuzzleProgress = {
  readonly version: 1;
  readonly completed: boolean;
  readonly completedAt: string | null;
  readonly difficulty: PuzzleDifficulty | null;
  readonly imageSource: PuzzleImageSource | null;
};

export const PUZZLE_SCHEMA_VERSION = 1;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const isDifficulty = (value: unknown): value is PuzzleDifficulty =>
  value === "easy" || value === "medium" || value === "hard";

const isImageSource = (value: unknown): value is PuzzleImageSource =>
  value === "default" || value === "custom";

const parseTimestamp = (value: unknown): string | null => {
  if (typeof value !== "string" || Number.isNaN(Date.parse(value))) {
    return null;
  }
  return value;
};

/**
 * Rebuilds the record field by field, keeping what is valid and dropping the
 * rest. A different schema version, or anything that is not a plain object, is
 * discarded outright rather than half-trusted.
 */
export const parsePuzzleProgress = (
  raw: unknown,
): BirthdayPuzzleProgress | null => {
  if (!isRecord(raw) || raw.version !== PUZZLE_SCHEMA_VERSION) {
    return null;
  }

  const completed = raw.completed === true;

  return {
    version: PUZZLE_SCHEMA_VERSION,
    completed,
    // Only a completed run has a meaningful finish time.
    completedAt: completed ? parseTimestamp(raw.completedAt) : null,
    difficulty: isDifficulty(raw.difficulty) ? raw.difficulty : null,
    imageSource: isImageSource(raw.imageSource) ? raw.imageSource : null,
  };
};

/** Returns null when there is nothing usable — missing, malformed or outdated. */
export const readPuzzleProgress = (): BirthdayPuzzleProgress | null => {
  if (typeof window === "undefined") {
    return null;
  }

  try {
    const raw = window.localStorage.getItem(birthdayConfig.puzzle.storageKey);
    if (raw === null) {
      return null;
    }
    return parsePuzzleProgress(JSON.parse(raw));
  } catch {
    // Unavailable storage (private mode, disabled cookies) or invalid JSON.
    return null;
  }
};

/** Best-effort write; full or blocked storage must not break the game. */
export const writePuzzleProgress = (progress: BirthdayPuzzleProgress): void => {
  if (typeof window === "undefined") {
    return;
  }

  try {
    window.localStorage.setItem(
      birthdayConfig.puzzle.storageKey,
      JSON.stringify(progress),
    );
  } catch {
    // Progress stays in React state for this session; nothing else to do.
  }
};

export const clearPuzzleProgress = (): void => {
  if (typeof window === "undefined") {
    return;
  }

  try {
    window.localStorage.removeItem(birthdayConfig.puzzle.storageKey);
  } catch {
    // Nothing to clean up if storage is unavailable.
  }
};
