import { useEffect, useRef } from "react";

import { birthdayConfig } from "@/config/birthday";

type PuzzleTutorialDialogProps = {
  onStart: () => void;
};

/**
 * Shown once per fresh puzzle session, after the difficulty and picture are
 * chosen and after the board has been shuffled, but before any tile can move.
 *
 * The shuffled board sits behind this overlay the whole time — see
 * `PuzzleGameDialog`, which keeps `SlidingPuzzleBoard` mounted with
 * `interactive={false}` rather than swapping it out, so nothing is
 * regenerated when this dialog closes.
 *
 * No separate focus trap here: this renders nested inside
 * `PuzzleGameDialog`'s own dialog container, whose trap already confines Tab
 * to this subtree (every board control is `disabled` while the tutorial is
 * up, so this button is the only stop). A second trap would just be a
 * duplicate global keydown listener.
 */
export function PuzzleTutorialDialog({ onStart }: PuzzleTutorialDialogProps) {
  const { tutorial } = birthdayConfig.puzzle;

  const startRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    startRef.current?.focus();
  }, []);

  const headingId = "birthday-puzzle-tutorial-title";
  const noteId = "birthday-puzzle-tutorial-note";

  return (
    <div className="absolute inset-0 z-50 flex items-center justify-center p-3 sm:p-6">
      <div
        aria-hidden="true"
        className="bd-scrim absolute inset-0 bg-bd-warm-brown/35 backdrop-blur-[3px]"
      />

      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={headingId}
        aria-describedby={noteId}
        className="bd-shadow-card relative max-h-full w-full max-w-[26rem] overflow-y-auto rounded-[2rem] bg-linear-to-br from-bd-soft-pink via-white/80 to-bd-peach p-[3px]"
      >
        <div className="bd-card bd-pixel-frame rounded-[calc(2rem-3px)] bg-bd-cream/95 px-5 py-6 text-center backdrop-blur-md sm:px-7">
          <h2
            id={headingId}
            className="bd-card-title font-display text-xl font-extrabold text-bd-deep-rose sm:text-2xl"
          >
            {tutorial.title}
          </h2>

          {/*
            The worked example: a movable tile sliding into the empty slot
            beside it. Purely decorative — the instruction text below carries
            the actual rule for screen readers.
          */}
          <div
            aria-hidden="true"
            className="mt-4 flex items-center justify-center gap-2"
          >
            <div className="bd-puzzle-tutorial-tile bd-puzzle-tutorial-tile-movable" />
            <span className="bd-puzzle-tutorial-arrow">→</span>
            <div className="bd-puzzle-tutorial-tile bd-puzzle-tutorial-tile-empty">
              <span className="text-base text-bd-coral/50">♥</span>
            </div>
          </div>

          <p className="bd-card-message mt-4 text-[0.92rem] leading-relaxed text-bd-warm-brown">
            {tutorial.instruction}
          </p>

          <p
            id={noteId}
            className="mt-2 text-xs leading-relaxed text-bd-warm-brown/80"
          >
            {tutorial.note}
          </p>

          <button
            ref={startRef}
            type="button"
            onClick={onStart}
            className="bd-card-button bd-shadow-button mt-5 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-linear-to-r from-bd-deep-rose to-bd-deep-orange px-7 font-pixel text-[0.6rem] leading-none text-white transition duration-200 hover:-translate-y-0.5 hover:brightness-110 focus-visible:outline-4 focus-visible:outline-offset-[3px] focus-visible:outline-bd-warm-brown active:translate-y-0 sm:w-auto"
          >
            <span aria-hidden="true">▶</span>
            {tutorial.startLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
