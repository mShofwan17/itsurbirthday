import { birthdayConfig } from "@/config/birthday";
import type { BirthdayThemeMode } from "@/lib/themeStorage";

const MODES: readonly {
  readonly mode: BirthdayThemeMode;
  readonly glyph: string;
}[] = [
  { mode: "day", glyph: "☀" },
  { mode: "night", glyph: "☾" },
];

type ThemeModeToggleProps = {
  mode: BirthdayThemeMode;
  onChange: (mode: BirthdayThemeMode) => void;
};

/**
 * Siang / Malam segmented control. Sits opposite the music toggle so neither
 * covers the other, and stays reachable during play without overlapping the
 * on-screen game controls.
 */
export function ThemeModeToggle({ mode, onChange }: ThemeModeToggleProps) {
  const { theme } = birthdayConfig;

  return (
    <div
      role="group"
      aria-label={theme.groupLabel}
      className="bd-shadow-control absolute left-[max(0.75rem,env(safe-area-inset-left))] top-[max(0.75rem,env(safe-area-inset-top))] z-40 inline-flex gap-1 rounded-2xl border-2 border-bd-soft-pink bg-white/85 p-1 backdrop-blur-sm"
    >
      {MODES.map((option) => {
        const selected = option.mode === mode;
        const label = option.mode === "day" ? theme.dayLabel : theme.nightLabel;

        return (
          <button
            key={option.mode}
            type="button"
            onClick={() => onChange(option.mode)}
            aria-pressed={selected}
            className={`inline-flex min-h-9 items-center gap-1.5 rounded-xl px-2.5 text-xs font-bold transition duration-200 focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-bd-warm-brown sm:px-3 ${
              selected
                ? "bg-linear-to-r from-bd-deep-rose to-bd-deep-orange text-white"
                : "text-bd-warm-brown hover:bg-bd-soft-pink/40"
            }`}
          >
            <span aria-hidden="true">{option.glyph}</span>
            {/* The glyph carries it on a phone; the word returns when there's room. */}
            <span className="hidden sm:inline">{label}</span>
            <span className="sr-only sm:hidden">{label}</span>
          </button>
        );
      })}
    </div>
  );
}
