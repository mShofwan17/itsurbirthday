import { useEffect, useRef } from "react";

import { birthdayConfig } from "@/config/birthday";
import type { TypewriterLetter } from "@/hooks/useTypewriterLetter";
import type { BirthdayLetterSection } from "@/lib/birthdayLetter";
import { letterToPlainText } from "@/lib/birthdayLetter";

/** Below this distance from the bottom the paper keeps following the cursor. */
const FOLLOW_THRESHOLD_PX = 56;

type BirthdayNotebookLetterProps = {
  sections: readonly BirthdayLetterSection[];
  /**
   * Owned by the parent so the save button can finish the letter before it
   * renders the paper to an image.
   */
  typed: TypewriterLetter;
};

/**
 * Lined notebook paper with the letter written onto it.
 *
 * The paper itself is pure CSS — warm-white surface, repeating blue rules,
 * punched holes down the left strip and a red margin — so there is no paper
 * image to load, it reflows properly on a phone, and it exports cleanly.
 */
export function BirthdayNotebookLetter({
  sections,
  typed,
}: BirthdayNotebookLetterProps) {
  const letter = birthdayConfig.finalLetter;

  const scrollRef = useRef<HTMLDivElement>(null);
  /** Cleared as soon as the reader scrolls up, restored if they come back down. */
  const followCursorRef = useRef(true);

  // Keep the newest words in view while writing, unless the reader has scrolled
  // away to re-read something.
  useEffect(() => {
    const element = scrollRef.current;
    if (!element || !followCursorRef.current) {
      return;
    }
    element.scrollTop = element.scrollHeight;
  }, [typed.revealedCharacters]);

  const handleScroll = () => {
    const element = scrollRef.current;
    if (!element) {
      return;
    }
    const distanceFromBottom =
      element.scrollHeight - element.scrollTop - element.clientHeight;
    followCursorRef.current = distanceFromBottom < FOLLOW_THRESHOLD_PX;
  };

  return (
    <div className="relative z-30 flex max-w-full flex-col items-center">
      <article className="bd-notebook" aria-label={letter.paperAriaLabel}>
        <div aria-hidden="true" className="bd-notebook-holes" />
        <div aria-hidden="true" className="bd-notebook-margin" />

        <div
          ref={scrollRef}
          onScroll={handleScroll}
          className="bd-notebook-content"
        >
          {/*
            The animated copy is hidden from assistive tech so the letter is not
            re-announced on every keystroke; the full text below carries it
            instead.
          */}
          <div aria-hidden="true">
            {typed.sections.map((section) =>
              section.kind === "heading" ? (
                <h2 key={section.id} className="bd-notebook-heading">
                  {section.visibleText}
                  {section.isActive && <span className="bd-notebook-caret" />}
                </h2>
              ) : (
                <p key={section.id} className="bd-notebook-line">
                  {section.visibleText}
                  {section.isActive && <span className="bd-notebook-caret" />}
                </p>
              ),
            )}
          </div>

          <p className="sr-only">{letterToPlainText(sections)}</p>
        </div>
      </article>

      {!typed.isComplete && (
        // Left out of the exported image: it is a control, not part of the letter.
        <div data-export-exclude="true" className="mt-3 flex justify-center">
          <button
            type="button"
            onClick={typed.skip}
            className="bd-puzzle-action min-h-11 rounded-xl border-2 border-bd-soft-pink bg-white/85 px-4 text-xs font-bold text-bd-deep-rose transition duration-200 hover:border-bd-coral hover:bg-white focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-bd-warm-brown"
          >
            {letter.skipTypingLabel}
          </button>
        </div>
      )}
    </div>
  );
}
