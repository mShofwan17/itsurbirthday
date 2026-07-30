import { useEffect, useMemo, useRef, useState } from "react";

import { birthdayConfig } from "@/config/birthday";
import { useFocusTrap } from "@/hooks/useFocusTrap";
import { usePrefersReducedMotion } from "@/hooks/usePrefersReducedMotion";
import { useSaveBirthdayLetter } from "@/hooks/useSaveBirthdayLetter";
import { useTypewriterLetter } from "@/hooks/useTypewriterLetter";
import { buildBirthdayLetter } from "@/lib/birthdayLetter";
import type { BirthdayQuizResult } from "@/lib/quizStorage";

import { BalloonDecorations } from "./BalloonDecorations";
import { BirthdayNotebookLetter } from "./BirthdayNotebookLetter";
import { CelebrationEffects } from "./CelebrationEffects";
import { FinalActions } from "./FinalActions";
import { PreferredGiftVisual } from "./PreferredGiftVisual";

/** Celebration first, then the paper — the letter is not dropped on at once. */
type FinalStage = "introduction" | "letter";

type FinalBirthdayExperienceProps = {
  /** Saved answers; `null` or incomplete falls back to a generic paragraph. */
  quizResult: BirthdayQuizResult | null;
  /** Clears all saved progress and returns to the welcome screen. */
  onReplay: () => void;
  /**
   * Whether the finish song has finished. Until it has, the open button is
   * greyed out and inert, so the letter never cuts the celebration short.
   */
  canOpenLetter: boolean;
  /**
   * Seconds still to wait, shown on the locked button. `null` when the wait has
   * no known length, in which case only the wording is shown — better than a
   * countdown that might never move.
   */
  waitingSeconds: number | null;
};

/**
 * Everything the player sees after the finish line: a short celebration, the
 * gift they picked back at Checkpoint 1, and the handwritten letter.
 *
 * The Phaser world stays visible and paused behind a softened backdrop — the
 * outer phase machine keeps gameplay switched off for as long as this is open.
 */
export function FinalBirthdayExperience({
  quizResult,
  onReplay,
  canOpenLetter,
  waitingSeconds,
}: FinalBirthdayExperienceProps) {
  const letter = birthdayConfig.finalLetter;
  const prefersReducedMotion = usePrefersReducedMotion();

  const [stage, setStage] = useState<FinalStage>("introduction");

  const waitingHintId = "birthday-letter-waiting-hint";

  const containerRef = useRef<HTMLDivElement>(null);
  const openButtonRef = useRef<HTMLButtonElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  /** The gift + paper composition, which is what gets rendered to PNG. */
  const captureRef = useRef<HTMLDivElement>(null);

  useFocusTrap(containerRef, true);

  // Built once per set of answers, before any typing starts.
  const sections = useMemo(() => buildBirthdayLetter(quizResult), [quizResult]);

  // Lifted out of the paper so the save button can finish the letter first.
  const typed = useTypewriterLetter(sections, prefersReducedMotion);

  const { status: saveStatus, save } = useSaveBirthdayLetter({
    nodeRef: captureRef,
    onBeforeCapture: typed.skip,
  });

  // Move focus into the experience, then onto the letter once it opens.
  useEffect(() => {
    if (stage === "introduction") {
      openButtonRef.current?.focus();
    } else {
      headingRef.current?.focus();
    }
  }, [stage]);

  return (
    <div className="absolute inset-0 z-50 flex items-center justify-center overflow-hidden p-3 sm:p-6">
      <div
        aria-hidden="true"
        className="bd-scrim absolute inset-0 bg-bd-warm-brown/45 backdrop-blur-[3px]"
      />

      <CelebrationEffects />

      <div
        ref={containerRef}
        role="dialog"
        aria-modal="true"
        aria-label={letter.dialogLabel}
        className="relative z-30 flex max-h-full w-full flex-col items-center justify-center"
      >
        {stage === "introduction" ? (
          <div className="bd-shadow-card w-full max-w-[28rem] rounded-[2rem] bg-linear-to-br from-bd-soft-pink via-white/80 to-bd-peach p-[3px]">
            <div className="bd-card bd-pixel-frame rounded-[calc(2rem-3px)] bg-bd-cream/95 px-6 py-7 text-center">
              <h2 className="bd-card-title font-display text-2xl font-extrabold text-bd-deep-rose sm:text-3xl">
                {letter.introTitle}
              </h2>
              <p className="bd-card-message mt-3 text-[0.95rem] leading-relaxed text-bd-warm-brown">
                {letter.introMessage}
              </p>
              <button
                ref={openButtonRef}
                type="button"
                // `aria-disabled` rather than `disabled`: a disabled button
                // cannot take focus, and this one is the focus target when the
                // stage opens. The click is guarded instead, so it is inert
                // either way — including via Enter or Space.
                aria-disabled={!canOpenLetter}
                aria-describedby={
                  canOpenLetter ? undefined : waitingHintId
                }
                onClick={() => {
                  if (!canOpenLetter) {
                    return;
                  }
                  setStage("letter");
                }}
                className={`bd-card-button mt-6 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl px-7 font-pixel text-[0.6rem] leading-none transition duration-200 focus-visible:outline-4 focus-visible:outline-offset-[3px] focus-visible:outline-bd-warm-brown sm:w-auto ${
                  canOpenLetter
                    ? "bd-shadow-button bg-linear-to-r from-bd-deep-rose to-bd-deep-orange text-white hover:-translate-y-0.5 hover:brightness-110 active:translate-y-0"
                    : "cursor-not-allowed bg-neutral-300 text-neutral-500"
                }`}
              >
                <span aria-hidden="true">{canOpenLetter ? "💌" : "🎵"}</span>
                {letter.introButtonLabel}
                {!canOpenLetter && waitingSeconds !== null && (
                  // Hidden from assistive tech: it changes every second, and the
                  // hint below already carries the same meaning in words.
                  <span
                    aria-hidden="true"
                    className="ml-1 rounded-md bg-neutral-400/40 px-1.5 py-0.5 tabular-nums"
                  >
                    {waitingSeconds}s
                  </span>
                )}
              </button>

              {!canOpenLetter && (
                <p
                  id={waitingHintId}
                  className="mt-3 text-xs font-semibold text-bd-warm-brown/80"
                >
                  {letter.introWaitingHint}
                </p>
              )}
            </div>
          </div>
        ) : (
          <div className="bd-final-letter flex max-h-full w-full flex-col items-center">
            {/*
              The capture node. Balloons live inside it so they frame the paper
              rather than the viewport, and sit behind it — which is what keeps
              them off the text while still overlapping its outer edge.
            */}
            <div
              ref={captureRef}
              className="relative flex w-full flex-col items-center"
            >
              <BalloonDecorations />

              <PreferredGiftVisual
                preferredGift={quizResult?.answers.preferredGift ?? null}
              />

              {/* Focus target; the visible title is written on the paper. */}
              <h2 ref={headingRef} tabIndex={-1} className="sr-only">
                {letter.dialogLabel}
              </h2>

              <BirthdayNotebookLetter sections={sections} typed={typed} />
            </div>

            {typed.isComplete && (
              <FinalActions
                saveStatus={saveStatus}
                onSave={save}
                onReplay={onReplay}
              />
            )}
          </div>
        )}
      </div>
    </div>
  );
}
