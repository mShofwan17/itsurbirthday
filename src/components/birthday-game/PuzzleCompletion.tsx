/* eslint-disable @next/next/no-img-element -- renders a blob object URL produced
   in the browser, which next/image cannot optimise. */

import { useEffect, useRef } from "react";

import { birthdayConfig } from "@/config/birthday";
import { formatElapsed } from "@/lib/puzzle";

import type { PuzzleAttemptStats } from "./SlidingPuzzleBoard";

type PuzzleCompletionProps = {
  imageUrl: string;
  stats: PuzzleAttemptStats | null;
  onContinue: () => void;
};

/** The finished picture, a warm word, and the way back to the level. */
export function PuzzleCompletion({
  imageUrl,
  stats,
  onContinue,
}: PuzzleCompletionProps) {
  const { puzzle } = birthdayConfig;
  const continueRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    continueRef.current?.focus();
  }, []);

  return (
    <div className="text-center">
      <div className="bd-puzzle-preview bd-puzzle-reveal relative mx-auto mt-3 w-full max-w-[22rem] overflow-hidden rounded-2xl border-2 border-bd-soft-pink">
        <img
          src={imageUrl}
          alt=""
          draggable={false}
          className="size-full object-cover"
        />
      </div>

      <h3 className="bd-card-title mt-4 font-display text-xl font-extrabold text-bd-deep-rose sm:text-2xl">
        {puzzle.completionTitle}
      </h3>

      <p className="bd-card-message mt-3 text-[0.95rem] leading-relaxed text-bd-warm-brown">
        {puzzle.completionMessage}
      </p>

      {stats && (
        <p className="mt-2 text-xs font-semibold text-bd-warm-brown/80">
          {puzzle.movesLabel}: {stats.moves} · {puzzle.timeLabel}:{" "}
          {formatElapsed(stats.elapsedSeconds)}
        </p>
      )}

      <button
        ref={continueRef}
        type="button"
        onClick={onContinue}
        className="bd-card-button bd-shadow-button mt-6 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-linear-to-r from-bd-deep-rose to-bd-deep-orange px-7 font-pixel text-[0.6rem] leading-none text-white transition duration-200 hover:-translate-y-0.5 hover:brightness-110 focus-visible:outline-4 focus-visible:outline-offset-[3px] focus-visible:outline-bd-warm-brown active:translate-y-0 active:brightness-95 sm:w-auto"
      >
        <span aria-hidden="true">♥</span>
        {puzzle.continueLabel}
      </button>
    </div>
  );
}
