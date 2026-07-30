/* eslint-disable @next/next/no-img-element -- next/image re-encodes and can
   drop GIF animation frames; a plain <img> keeps the quiz cats animating. */

import { useEffect, useRef, useState } from "react";

import { birthdayConfig } from "@/config/birthday";
import { useFocusTrap } from "@/hooks/useFocusTrap";

/**
 * How long the options stay disabled after a pick. Deliberately independent of
 * the motion preference: it is a double-submit guard, not decoration.
 */
const ANSWER_COOLDOWN_MS = 320;

type CheckpointQuizDialogProps = {
  questionIndex: number;
  isCompleted: boolean;
  onAnswer: (questionIndex: number, optionIndex: number) => void;
  onContinue: () => void;
};

/**
 * The Checkpoint 1 condition quiz: one question at a time, no way back and no
 * way out until all five are answered.
 *
 * The dialog only reports which option index was picked; turning that into a
 * weight, a running total and a stored record is the reducer's and the storage
 * module's job.
 */
export function CheckpointQuizDialog({
  questionIndex,
  isCompleted,
  onAnswer,
  onContinue,
}: CheckpointQuizDialogProps) {
  const { quiz } = birthdayConfig;
  const questions = quiz.questions;
  const total = questions.length;

  const dialogRef = useRef<HTMLDivElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const continueRef = useRef<HTMLButtonElement>(null);
  const cooldownRef = useRef<number | null>(null);

  const [transitioning, setTransitioning] = useState(false);
  const [pending, setPending] = useState<{
    index: number;
    option: number;
  } | null>(null);
  const [catFailed, setCatFailed] = useState<ReadonlySet<string>>(
    () => new Set(),
  );

  useFocusTrap(dialogRef, true);

  const question = questions[questionIndex] ?? null;
  const showCompletion = isCompleted || question === null;

  // Focus follows the flow: the new question's heading, or the way out.
  useEffect(() => {
    if (showCompletion) {
      continueRef.current?.focus();
    } else {
      headingRef.current?.focus();
    }
  }, [showCompletion, questionIndex]);

  useEffect(
    () => () => {
      if (cooldownRef.current !== null) {
        window.clearTimeout(cooldownRef.current);
      }
    },
    [],
  );

  const handleAnswer = (optionIndex: number) => {
    // First of three guards against a double-click landing two answers: this
    // one, the disabled buttons below, and the reducer checking the index.
    if (transitioning || question === null) {
      return;
    }

    setTransitioning(true);
    setPending({ index: questionIndex, option: optionIndex });

    // Held back for the cooldown so the pick is actually visible before the
    // next question replaces it.
    cooldownRef.current = window.setTimeout(() => {
      setTransitioning(false);
      onAnswer(questionIndex, optionIndex);
    }, ANSWER_COOLDOWN_MS);
  };

  const selectedOption =
    pending !== null && pending.index === questionIndex ? pending.option : null;

  const completionCatPath = questions[total - 1].catAnimationPath;
  const catPath = question?.catAnimationPath ?? completionCatPath;

  return (
    <div className="absolute inset-0 z-50 flex items-center justify-center p-3 sm:p-6">
      <div
        aria-hidden="true"
        className="bd-scrim absolute inset-0 bg-bd-warm-brown/35 backdrop-blur-[3px]"
      />

      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="birthday-quiz-title"
        aria-describedby={
          showCompletion ? "birthday-quiz-completion" : "birthday-quiz-support"
        }
        className="bd-shadow-card relative max-h-full w-full max-w-[32rem] overflow-y-auto rounded-[2rem] bg-linear-to-br from-bd-soft-pink via-white/80 to-bd-peach p-[3px]"
      >
        <div className="bd-card bd-pixel-frame rounded-[calc(2rem-3px)] bg-bd-cream/95 px-5 py-6 text-center backdrop-blur-md sm:px-8 sm:py-7">
          <p
            id="birthday-quiz-title"
            className="font-pixel text-[0.55rem] leading-relaxed text-bd-deep-rose sm:text-[0.62rem]"
          >
            {quiz.title}
          </p>

          {/*
            Fixed box, so swapping between differently sized GIFs — and the
            image failing to load — never shifts the layout underneath.
          */}
          <div className="mx-auto mt-3 flex size-24 items-center justify-center sm:size-28">
            {!catFailed.has(catPath) && (
              <img
                key={catPath}
                src={catPath}
                alt=""
                draggable={false}
                onError={() =>
                  setCatFailed((current) => new Set(current).add(catPath))
                }
                className="bd-quiz-cat size-full object-contain"
              />
            )}
          </div>

          {showCompletion ? (
            <>
              <h3 className="bd-card-title mt-3 font-display text-xl font-extrabold text-bd-deep-rose sm:text-2xl">
                {quiz.completionTitle}
              </h3>

              <p
                id="birthday-quiz-completion"
                className="bd-card-message mt-3 text-[0.95rem] leading-relaxed text-bd-warm-brown"
              >
                {quiz.completionMessage}
              </p>

              <button
                ref={continueRef}
                type="button"
                onClick={onContinue}
                className="bd-card-button bd-shadow-button mt-6 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-linear-to-r from-bd-deep-rose to-bd-deep-orange px-7 font-pixel text-[0.62rem] leading-none text-white transition duration-200 hover:-translate-y-0.5 hover:brightness-110 focus-visible:outline-4 focus-visible:outline-offset-[3px] focus-visible:outline-bd-warm-brown active:translate-y-0 active:brightness-95 sm:w-auto"
              >
                <span aria-hidden="true">♥</span>
                {quiz.continueLabel}
              </button>
            </>
          ) : (
            <div key={`question-${questionIndex}`} className="bd-quiz-step">
              <p className="mt-3 text-xs font-bold tracking-wide text-bd-deep-orange">
                {quiz.progressLabel(questionIndex + 1, total)}
              </p>

              {/* Decorative mirror of the text above, so colour is never the
                  only carrier of the progress information. */}
              <div
                aria-hidden="true"
                className="mt-2 flex justify-center gap-1.5"
              >
                {questions.map((step, index) => (
                  <span
                    key={step.id}
                    className={`h-1.5 rounded-full transition-all duration-300 ${
                      index < questionIndex
                        ? "w-6 bg-bd-deep-rose"
                        : index === questionIndex
                          ? "w-9 bg-bd-warm-orange"
                          : "w-6 bg-bd-warm-brown/20"
                    }`}
                  />
                ))}
              </div>

              <h3
                ref={headingRef}
                tabIndex={-1}
                className="mt-4 font-display text-lg font-extrabold leading-snug text-bd-warm-brown outline-none sm:text-xl"
              >
                {question.question}
              </h3>

              <ul className="mt-4 flex flex-col gap-2 text-left">
                {question.options.map((option, optionIndex) => {
                  const isSelected = selectedOption === optionIndex;
                  return (
                    <li key={option.text}>
                      <button
                        type="button"
                        disabled={transitioning}
                        onClick={() => handleAnswer(optionIndex)}
                        className={`bd-quiz-option flex min-h-14 w-full items-center gap-3 rounded-2xl border-2 px-4 py-3 text-left text-[0.9rem] font-semibold leading-snug transition duration-200 focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-bd-warm-brown disabled:cursor-default ${
                          isSelected
                            ? "border-bd-deep-rose bg-linear-to-r from-bd-soft-pink to-bd-peach text-bd-deep-rose"
                            : "border-bd-soft-pink bg-white/85 text-bd-warm-brown hover:-translate-y-0.5 hover:border-bd-coral hover:bg-white active:translate-y-0"
                        }`}
                      >
                        <span
                          aria-hidden="true"
                          className={`grid size-5 shrink-0 place-items-center rounded-full border-2 text-[0.6rem] ${
                            isSelected
                              ? "border-bd-deep-rose bg-bd-deep-rose text-white"
                              : "border-bd-coral/60"
                          }`}
                        >
                          {isSelected ? "♥" : ""}
                        </span>
                        {option.text}
                      </button>
                    </li>
                  );
                })}
              </ul>

              <p
                id="birthday-quiz-support"
                className="mt-4 text-[0.72rem] leading-relaxed text-bd-warm-brown/80"
              >
                {quiz.supportingText}
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
