import { birthdayConfig } from "@/config/birthday";

/** Which sky the game is showing. */
export type BirthdayThemeMode = "day" | "night";

export const DEFAULT_THEME_MODE: BirthdayThemeMode = "day";

const isThemeMode = (value: unknown): value is BirthdayThemeMode =>
  value === "day" || value === "night";

/**
 * The day/night choice is a harmless visual preference, so it lives under its
 * own key and is *not* cleared when gameplay progress is wiped — see
 * `resetGameProgress`.
 */
const readStoredThemeMode = (): BirthdayThemeMode => {
  if (typeof window === "undefined") {
    return DEFAULT_THEME_MODE;
  }

  try {
    const raw = window.localStorage.getItem(birthdayConfig.theme.storageKey);
    return isThemeMode(raw) ? raw : DEFAULT_THEME_MODE;
  } catch {
    // Unavailable storage (private mode, disabled cookies).
    return DEFAULT_THEME_MODE;
  }
};

/**
 * A tiny external store, so React can read the saved mode through
 * `useSyncExternalStore` — that keeps the server and the first client render in
 * agreement without setting state from an effect.
 */
let currentMode: BirthdayThemeMode | null = null;
const listeners = new Set<() => void>();

/** Cached, so repeated calls in one render always agree. */
export const getThemeModeSnapshot = (): BirthdayThemeMode => {
  if (currentMode === null) {
    currentMode = readStoredThemeMode();
  }
  return currentMode;
};

/** The server cannot know the preference; day keeps hydration consistent. */
export const getThemeModeServerSnapshot = (): BirthdayThemeMode =>
  DEFAULT_THEME_MODE;

export const subscribeThemeMode = (listener: () => void): (() => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

export const setStoredThemeMode = (mode: BirthdayThemeMode): void => {
  currentMode = mode;

  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(birthdayConfig.theme.storageKey, mode);
    } catch {
      // The choice still applies for this session; nothing else to do.
    }
  }

  for (const listener of listeners) {
    listener();
  }
};
