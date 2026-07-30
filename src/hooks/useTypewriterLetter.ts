"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { birthdayConfig } from "@/config/birthday";
import type { BirthdayLetterSection } from "@/lib/birthdayLetter";

/** A section plus however much of it has been written so far. */
export type TypedLetterSection = BirthdayLetterSection & {
  /** The slice currently on the paper. Empty until this section is reached. */
  readonly visibleText: string;
  /** True while this is the section the cursor sits in. */
  readonly isActive: boolean;
};

export type TypewriterLetter = {
  readonly sections: readonly TypedLetterSection[];
  readonly isComplete: boolean;
  /** Reveals everything at once. Safe to call when already complete. */
  readonly skip: () => void;
  /** How far through the letter the cursor is, for the auto-scroll effect. */
  readonly revealedCharacters: number;
};

/**
 * Writes the letter onto the paper a few characters at a time.
 *
 * One interval drives a single character counter, and each section derives its
 * visible slice from that — so there is only ever one timer no matter how many
 * paragraphs there are, and it is cleared on unmount, on skip, and whenever the
 * letter itself changes.
 *
 * With `prefersReducedMotion` the whole letter is present from the first render
 * and no timer is started at all.
 */
export function useTypewriterLetter(
  sections: readonly BirthdayLetterSection[],
  prefersReducedMotion: boolean,
): TypewriterLetter {
  const { tickMs, charactersPerTick } = birthdayConfig.finalLetter.typing;

  const totalCharacters = useMemo(
    () => sections.reduce((total, section) => total + section.text.length, 0),
    [sections],
  );

  const [revealedCharacters, setRevealedCharacters] = useState(() =>
    prefersReducedMotion ? totalCharacters : 0,
  );

  const intervalRef = useRef<number | null>(null);

  const clearTimer = useCallback(() => {
    if (intervalRef.current !== null) {
      window.clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
  }, []);

  const skip = useCallback(() => {
    clearTimer();
    setRevealedCharacters(totalCharacters);
  }, [clearTimer, totalCharacters]);

  useEffect(() => {
    if (prefersReducedMotion || totalCharacters === 0) {
      return;
    }

    // Guards against a second timer if this effect ever re-runs.
    clearTimer();

    intervalRef.current = window.setInterval(() => {
      setRevealedCharacters((current) => {
        const next = current + charactersPerTick;
        if (next >= totalCharacters) {
          clearTimer();
          return totalCharacters;
        }
        return next;
      });
    }, tickMs);

    return clearTimer;
  }, [
    charactersPerTick,
    clearTimer,
    prefersReducedMotion,
    tickMs,
    totalCharacters,
  ]);

  const typedSections = useMemo<readonly TypedLetterSection[]>(
    () =>
      sections.map((section, index) => {
        // Characters consumed by everything before this section. A handful of
        // paragraphs makes the repeated scan free, and it keeps the derivation
        // free of a mutable accumulator.
        const start = sections
          .slice(0, index)
          .reduce((total, earlier) => total + earlier.text.length, 0);

        const availableHere = revealedCharacters - start;
        const visibleLength = Math.max(
          0,
          Math.min(section.text.length, availableHere),
        );

        return {
          ...section,
          visibleText: section.text.slice(0, visibleLength),
          isActive: availableHere > 0 && availableHere < section.text.length,
        };
      }),
    [revealedCharacters, sections],
  );

  return {
    sections: typedSections,
    isComplete: revealedCharacters >= totalCharacters,
    skip,
    revealedCharacters,
  };
}
