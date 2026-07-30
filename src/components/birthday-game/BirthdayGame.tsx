"use client";

import dynamic from "next/dynamic";
import {
  useCallback,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
} from "react";
import type { CSSProperties } from "react";

import type { BirthdayUiPalette } from "@/config/birthday";
import { birthdayConfig } from "@/config/birthday";
import { GameBridge } from "@/game/bridge";
import type { TimingAttempt } from "@/game/bridge";
import { CHECKPOINT_1_INDEX, CHECKPOINT_2_INDEX } from "@/game/level";
import { useBirthdayAudio } from "@/hooks/useBirthdayAudio";
import type { BirthdayAudioPhase } from "@/hooks/useBirthdayAudio";
import { useIsTouchDevice } from "@/hooks/useIsTouchDevice";
import { usePrefersReducedMotion } from "@/hooks/usePrefersReducedMotion";
import type { BirthdayPuzzleProgress } from "@/lib/puzzleStorage";
import { readPuzzleProgress, writePuzzleProgress } from "@/lib/puzzleStorage";
import { resetGameProgress } from "@/lib/resetGameProgress";
import { useThemeMode } from "@/hooks/useThemeMode";
import type {
  BirthdayQuizAnswers,
  BirthdayQuizResult,
  ConditionMetricAnswer,
} from "@/lib/quizStorage";
import {
  createEmptyQuizResult,
  firstUnansweredIndex,
  hasEveryAnswer,
  readQuizResult,
  sumConditionWeight,
  writeQuizResult,
} from "@/lib/quizStorage";

import { AnimatedCatDecorations } from "./AnimatedCatDecorations";
import { CheckpointQuizDialog } from "./CheckpointQuizDialog";
import { ConfirmStartDialog } from "./ConfirmStartDialog";
import { ControlsTutorialDialog } from "./ControlsTutorialDialog";
import { FinalBirthdayExperience } from "./FinalBirthdayExperience";
import { GameDialog } from "./GameDialog";
import { MusicControl } from "./MusicControl";
import type { PuzzleOutcome } from "./PuzzleGameDialog";
import { PuzzleGameDialog } from "./PuzzleGameDialog";
import { ThemeModeToggle } from "./ThemeModeToggle";
import { TouchControls } from "./TouchControls";
import { WelcomeCard } from "./WelcomeCard";

/** Phaser reaches for `window` and `canvas` at import time. */
const PhaserGame = dynamic(
  () => import("./PhaserGame").then((mod) => mod.PhaserGame),
  { ssr: false },
);

/** Must stay in step with the exit transition durations in the markup. */
const EXIT_DURATION_MS = 550;

type GamePhase =
  | "welcome"
  | "confirming"
  | "controls-tutorial"
  | "playing"
  | "quiz"
  | "puzzle"
  | "game-over"
  | "finished";

/**
 * Collapses the game phase onto the four moments `useBirthdayAudio` cares
 * about. "playing", "quiz" and "puzzle" all map to "gameplay" — moving among
 * them is then a no-op for audio, since the hook only reacts when its input
 * actually changes, which is exactly "keep the gameplay track playing softly
 * through checkpoint dialogs" with no extra code.
 */
const toAudioPhase = (phase: GamePhase): BirthdayAudioPhase => {
  switch (phase) {
    case "welcome":
    case "confirming":
    case "controls-tutorial":
      return "idle";
    case "game-over":
      return "failure";
    case "finished":
      return "finish";
    case "playing":
    case "quiz":
    case "puzzle":
      return "gameplay";
  }
};

/** The Checkpoint 1 quiz session. `null` whenever the quiz is not open. */
type QuizSession = {
  readonly phase: "answering" | "completed";
  readonly questionIndex: number;
};

type ActiveDialog =
  | { readonly kind: "confirm" }
  | { readonly kind: "controls-tutorial" }
  | { readonly kind: "quiz" }
  | { readonly kind: "puzzle" }
  | { readonly kind: "game-over"; readonly quip: string }
  | { readonly kind: "finish" }
  | null;

type GameState = {
  readonly phase: GamePhase;
  readonly dialog: ActiveDialog;
  readonly completedCheckpoints: readonly number[];
  readonly finishReached: boolean;
  readonly quizSession: QuizSession | null;
  /**
   * The saved quiz record: restored on load, filled in as questions are
   * answered, and persisted by an effect whenever it changes.
   */
  readonly quizResult: BirthdayQuizResult | null;
  /**
   * The saved puzzle record: restored on load, replaced only once the puzzle
   * dialog reports a finished attempt, then persisted by an effect. There is no
   * "in-progress" puzzle session in state — the puzzle dialog owns setup, board
   * and completion internally and only ever hands back a finished outcome.
   */
  readonly puzzleProgress: BirthdayPuzzleProgress | null;
};

type GameAction =
  | { readonly type: "restore-quiz"; readonly result: BirthdayQuizResult }
  | {
      readonly type: "restore-puzzle";
      readonly progress: BirthdayPuzzleProgress;
    }
  | { readonly type: "request-confirm" }
  | { readonly type: "confirm-start" }
  | { readonly type: "controls-tutorial-continue" }
  | { readonly type: "checkpoint"; readonly index: number }
  | {
      readonly type: "quiz-answer";
      readonly questionIndex: number;
      readonly optionIndex: number;
      readonly answeredAt: string;
    }
  | { readonly type: "quiz-continue" }
  | {
      readonly type: "puzzle-complete";
      readonly outcome: PuzzleOutcome;
      readonly completedAt: string;
    }
  | { readonly type: "reset-progress" }
  | { readonly type: "death"; readonly quip: string }
  | { readonly type: "finish" }
  | { readonly type: "restart" };

const INITIAL_STATE: GameState = {
  phase: "welcome",
  dialog: null,
  completedCheckpoints: [],
  finishReached: false,
  quizSession: null,
  quizResult: null,
  puzzleProgress: null,
};

/** Checkpoints whose completion is saved outside the session. */
const durableCheckpoints = (
  quizResult: BirthdayQuizResult | null,
  puzzleProgress: BirthdayPuzzleProgress | null,
): readonly number[] => {
  const done: number[] = [];
  if (quizResult?.completed) {
    done.push(CHECKPOINT_1_INDEX);
  }
  if (puzzleProgress?.completed) {
    done.push(CHECKPOINT_2_INDEX);
  }
  return done;
};

/**
 * Folds one answer into the stored record and re-derives the running total.
 *
 * Completion is deliberately *not* decided here — the reducer only marks the
 * record complete once the flow has actually reached the end of question five.
 * Returns the record untouched if the indexes do not resolve to a real option.
 */
function applyQuizAnswer(
  result: BirthdayQuizResult,
  questionIndex: number,
  optionIndex: number,
): BirthdayQuizResult {
  const question = birthdayConfig.quiz.questions[questionIndex];
  if (!question) {
    return result;
  }

  let answers: BirthdayQuizAnswers;

  if (question.type === "gift") {
    const option = question.options[optionIndex];
    if (!option) {
      return result;
    }
    answers = { ...result.answers, preferredGift: option.text };
  } else {
    const option = question.options[optionIndex];
    if (!option) {
      return result;
    }
    const answer: ConditionMetricAnswer = {
      selectedOption: option.text,
      weight: option.weight,
    };
    answers = { ...result.answers, [question.metricKey]: answer };
  }

  return {
    ...result,
    answers,
    totalConditionWeight: sumConditionWeight(answers),
  };
}

/**
 * Every transition is guarded on the phase it must come from, so a Phaser event
 * that arrives twice — or while a dialog is already open — is simply ignored.
 */
function reducer(state: GameState, action: GameAction): GameState {
  switch (action.type) {
    case "restore-quiz":
      // Only meaningful at boot, before anything has been played.
      if (state.phase !== "welcome") {
        return state;
      }
      return {
        ...state,
        quizResult: action.result,
        completedCheckpoints: durableCheckpoints(
          action.result,
          state.puzzleProgress,
        ),
      };

    case "restore-puzzle":
      if (state.phase !== "welcome") {
        return state;
      }
      return {
        ...state,
        puzzleProgress: action.progress,
        completedCheckpoints: durableCheckpoints(
          state.quizResult,
          action.progress,
        ),
      };

    case "request-confirm":
      return state.phase === "welcome"
        ? { ...state, phase: "confirming", dialog: { kind: "confirm" } }
        : state;

    case "confirm-start":
      // "Yes" opens the controls tutorial rather than starting play directly —
      // this is the only path that ever leads there, so a fresh game always
      // shows it exactly once, and death/checkpoint returns to "playing" never
      // pass through here again.
      return state.phase === "confirming"
        ? {
            ...state,
            phase: "controls-tutorial",
            dialog: { kind: "controls-tutorial" },
          }
        : state;

    case "controls-tutorial-continue":
      return state.phase === "controls-tutorial"
        ? { ...state, phase: "playing", dialog: null }
        : state;

    case "checkpoint": {
      if (
        state.phase !== "playing" ||
        state.completedCheckpoints.includes(action.index)
      ) {
        return state;
      }

      const completedCheckpoints = [
        ...state.completedCheckpoints,
        action.index,
      ];

      // Checkpoint 1 opens the condition quiz; Checkpoint 2 opens the photo
      // puzzle. The level only defines these two, so nothing else reaches here
      // — but an unrecognised index is ignored rather than crashing.
      if (action.index === CHECKPOINT_1_INDEX) {
        const quizResult = state.quizResult ?? createEmptyQuizResult();
        return {
          ...state,
          phase: "quiz",
          dialog: { kind: "quiz" },
          completedCheckpoints,
          quizResult,
          quizSession: {
            phase: "answering",
            // A part-answered record resumes where it stopped.
            questionIndex: firstUnansweredIndex(quizResult),
          },
        };
      }

      if (action.index === CHECKPOINT_2_INDEX) {
        return {
          ...state,
          phase: "puzzle",
          dialog: { kind: "puzzle" },
          completedCheckpoints,
        };
      }

      return state;
    }

    case "quiz-answer": {
      // Rejects a duplicate submission: the index must match the question the
      // dialog is actually showing.
      if (
        state.phase !== "quiz" ||
        state.quizSession === null ||
        state.quizSession.phase !== "answering" ||
        state.quizSession.questionIndex !== action.questionIndex ||
        state.quizResult === null
      ) {
        return state;
      }

      const withAnswer = applyQuizAnswer(
        state.quizResult,
        action.questionIndex,
        action.optionIndex,
      );
      const nextIndex = action.questionIndex + 1;
      const isLast = nextIndex >= birthdayConfig.quiz.questions.length;
      // `completed` needs both: the flow reached the end *and* every answer is
      // present. The timestamp comes from the action, keeping this pure.
      const completed = isLast && hasEveryAnswer(withAnswer.answers);

      return {
        ...state,
        quizResult: {
          ...withAnswer,
          completed,
          completedAt: completed ? action.answeredAt : null,
        },
        quizSession: {
          phase: isLast ? "completed" : "answering",
          questionIndex: isLast ? action.questionIndex : nextIndex,
        },
      };
    }

    case "quiz-continue":
      // Only reachable from the completion screen, so the quiz cannot be left
      // early and cannot be finished twice.
      if (
        state.phase !== "quiz" ||
        state.quizSession?.phase !== "completed"
      ) {
        return state;
      }
      return { ...state, phase: "playing", dialog: null, quizSession: null };

    case "puzzle-complete": {
      // Only reachable while the puzzle dialog is actually open, and the
      // dialog itself only calls this once solved — so this cannot fire twice.
      if (state.phase !== "puzzle") {
        return state;
      }
      const puzzleProgress: BirthdayPuzzleProgress = {
        version: 1,
        completed: true,
        completedAt: action.completedAt,
        difficulty: action.outcome.difficulty,
        imageSource: action.outcome.imageSource,
      };
      return { ...state, phase: "playing", dialog: null, puzzleProgress };
    }

    case "reset-progress":
      // Reachable from the welcome card and from the final letter — both wipe
      // every saved answer and hand the game back in its first-run state.
      if (state.phase !== "welcome" && state.phase !== "finished") {
        return state;
      }
      return INITIAL_STATE;

    case "death":
      return state.phase === "playing"
        ? {
            ...state,
            phase: "game-over",
            dialog: { kind: "game-over", quip: action.quip },
          }
        : state;

    case "finish":
      return state.phase === "playing"
        ? {
            ...state,
            phase: "finished",
            dialog: { kind: "finish" },
            finishReached: true,
          }
        : state;

    case "restart":
      if (state.phase !== "game-over" && state.phase !== "finished") {
        return state;
      }
      return {
        ...state,
        phase: "playing",
        dialog: null,
        // Session progress resets; completed dialogs do not, so Checkpoint 1
        // and Checkpoint 2 stay done after a fall.
        completedCheckpoints: durableCheckpoints(
          state.quizResult,
          state.puzzleProgress,
        ),
        finishReached: false,
        quizSession: null,
      };

    default:
      return state;
  }
}

const pickQuip = (): string => {
  const { quips } = birthdayConfig.gameOver;
  return quips[Math.floor(Math.random() * quips.length)];
};

/**
 * Owns the whole experience: the Phaser level underneath, the React overlays on
 * top, and the phase machine that connects them.
 *
 * The split is strict — Phaser runs the level and reports milestones, React owns
 * the card, the dialogs, the music and the application phase.
 */
export function BirthdayGame() {
  const [state, dispatch] = useReducer(reducer, INITIAL_STATE);

  // One bridge for the lifetime of the component; the Phaser game is bound to
  // it. Held in state rather than a ref so its identity is stable and readable
  // during render.
  const [bridge] = useState(() => new GameBridge());

  const rootRef = useRef<HTMLElement>(null);
  const prefersReducedMotion = usePrefersReducedMotion();
  const isTouchDevice = useIsTouchDevice();
  // One controller for idle music, gameplay music, and the two one-shot
  // effects — see `useBirthdayAudio` for the whole transition table.
  const music = useBirthdayAudio(toAudioPhase(state.phase));

  const [introMounted, setIntroMounted] = useState(true);
  /**
   * Driven by the scene while the final timing challenge is up. `attempt` is
   * which of the two goes is running, which is what switches the prompt over to
   * "Last Chance!" — the sequence itself stays entirely in the scene.
   */
  const [bossRing, setBossRing] = useState<{
    active: boolean;
    attempt: TimingAttempt;
  }>({ active: false, attempt: 1 });
  const introVisible =
    state.phase === "welcome" || state.phase === "confirming";

  /** Day/night, restored from storage without a hydration mismatch. */
  const { mode: themeMode, setMode: handleThemeModeChange } = useThemeMode();

  // One typed command; Phaser re-points its single sky image at the other
  // texture and refits it. No game instance and no sky object is recreated.
  useEffect(() => {
    bridge.setThemeMode(themeMode);
  }, [bridge, themeMode]);

  /**
   * Night swaps the eight UI colours behind the `bd-*` tokens. Only the keys the
   * night palette defines are projected, so both modes set exactly the same
   * variables; the notebook paper is a fixed warm white either way.
   */
  const paletteStyle = useMemo<CSSProperties>(() => {
    const active =
      themeMode === "night"
        ? birthdayConfig.theme.night
        : birthdayConfig.theme.day;

    return Object.keys(birthdayConfig.theme.night).reduce<
      Record<string, string>
    >((style, key) => {
      const cssName = key.replace(/[A-Z]/g, (char) => `-${char.toLowerCase()}`);
      style[`--bd-${cssName}`] = active[key as keyof BirthdayUiPalette];
      return style;
    }, {}) as CSSProperties;
  }, [themeMode]);

  // Let the card and decorations animate out before they leave the tree.
  useEffect(() => {
    if (introVisible || !introMounted) {
      return;
    }
    const timer = window.setTimeout(
      () => setIntroMounted(false),
      prefersReducedMotion ? 0 : EXIT_DURATION_MS,
    );
    return () => window.clearTimeout(timer);
  }, [introVisible, introMounted, prefersReducedMotion]);

  // Gameplay only runs in the "playing" phase; every dialog — including the
  // quiz — freezes the level, so nothing can move or fall behind it.
  useEffect(() => {
    bridge.setGameplayActive(state.phase === "playing");
  }, [bridge, state.phase]);

  // Restore saved quiz and puzzle progress once, before anything is played.
  useEffect(() => {
    const savedQuiz = readQuizResult();
    if (savedQuiz) {
      dispatch({ type: "restore-quiz", result: savedQuiz });
    }
    const savedPuzzle = readPuzzleProgress();
    if (savedPuzzle) {
      dispatch({ type: "restore-puzzle", progress: savedPuzzle });
    }
  }, []);

  const quizCompleted = state.quizResult?.completed === true;
  const puzzleCompleted = state.puzzleProgress?.completed === true;

  // Tell Phaser which checkpoints are permanently done, so a restored
  // checkpoint never re-triggers — not on the way past, not after a restart.
  useEffect(() => {
    const done: number[] = [];
    if (quizCompleted) {
      done.push(CHECKPOINT_1_INDEX);
    }
    if (puzzleCompleted) {
      done.push(CHECKPOINT_2_INDEX);
    }
    bridge.setCompletedCheckpoints(done);
  }, [bridge, quizCompleted, puzzleCompleted]);

  // Persist after every answer, so a closed tab mid-quiz loses nothing.
  useEffect(() => {
    if (state.quizResult) {
      writeQuizResult(state.quizResult);
    }
  }, [state.quizResult]);

  // Persist the puzzle outcome once the flow reports completion.
  useEffect(() => {
    if (state.puzzleProgress) {
      writePuzzleProgress(state.puzzleProgress);
    }
  }, [state.puzzleProgress]);

  // Destructured so the effect below depends on this alone — `playBoom` is
  // stable across renders, unlike the `music` object it lives on, which is
  // re-created on every phase-driven `isPlaying`/`isAvailable` change.
  const { playBoom } = music;

  useEffect(
    () =>
      bridge.subscribe((event) => {
        switch (event.kind) {
          case "checkpoint":
            dispatch({ type: "checkpoint", index: event.index });
            break;
          case "finish":
            dispatch({ type: "finish" });
            break;
          case "death":
            dispatch({ type: "death", quip: pickQuip() });
            break;
          case "boss-ring":
            setBossRing({ active: event.active, attempt: event.attempt });
            break;
          case "boss-success":
            playBoom();
            break;
        }
      }),
    [bridge, playBoom],
  );

  const handleStart = useCallback(() => {
    dispatch({ type: "request-confirm" });
  }, []);

  const handleConfirm = useCallback(() => {
    // Opens the controls tutorial next, not gameplay directly — see the
    // "confirm-start" reducer case.
    dispatch({ type: "confirm-start" });
  }, []);

  const handleControlsTutorialContinue = useCallback(() => {
    dispatch({ type: "controls-tutorial-continue" });
    // Hand keyboard control to the level rather than a button that is about
    // to unmount, so Space jumps instead of re-clicking it.
    rootRef.current?.focus();
  }, []);

  const handleRestart = useCallback(() => {
    // Reset the level first, then re-enter "playing" so gameplay resumes on an
    // already-clean scene.
    bridge.restartLevel();
    dispatch({ type: "restart" });
    rootRef.current?.focus();
  }, [bridge]);

  const handleQuizAnswer = useCallback(
    (questionIndex: number, optionIndex: number) => {
      dispatch({
        type: "quiz-answer",
        questionIndex,
        optionIndex,
        answeredAt: new Date().toISOString(),
      });
    },
    [],
  );

  const handleQuizContinue = useCallback(() => {
    dispatch({ type: "quiz-continue" });
    // Hand keyboard control back to the level rather than a button that is
    // about to unmount.
    rootRef.current?.focus();
  }, []);

  const handlePuzzleComplete = useCallback((outcome: PuzzleOutcome) => {
    dispatch({
      type: "puzzle-complete",
      outcome,
      completedAt: new Date().toISOString(),
    });
    rootRef.current?.focus();
  }, []);

  /**
   * The one full restart, shared by the welcome card and "Mainkan Lagi".
   *
   * Clears every saved gameplay key, drops all in-memory progress by returning
   * the reducer to its initial state, puts the level back at the start and brings
   * the Start Game card back. The Phaser game, the audio element and the
   * day/night preference are all left alone, so nothing is duplicated and a
   * harmless display choice survives.
   */
  const handleResetProgress = useCallback(() => {
    resetGameProgress();
    // Cleared *before* the level restart, not by the effect that follows it: the
    // scene picks its respawn point from the completed checkpoints it currently
    // knows about, so a stale set here would drop a full reset at Checkpoint 2
    // instead of back at the start.
    bridge.setCompletedCheckpoints([]);
    bridge.restartLevel();
    dispatch({ type: "reset-progress" });
    setIntroMounted(true);
    rootRef.current?.focus();
  }, [bridge]);

  const { dialog, quizSession } = state;
  const hasSavedProgress =
    state.quizResult !== null || state.puzzleProgress !== null;

  return (
    <main
      ref={rootRef}
      tabIndex={-1}
      // The palette overrides the day defaults `layout.tsx` puts on <body>, and
      // the attribute lets CSS add the moonlit wash on top.
      style={paletteStyle}
      data-theme-mode={themeMode}
      className="relative h-dvh w-full overflow-hidden bg-bd-cream outline-none"
    >
      <PhaserGame bridge={bridge} />

      {/* Soft romantic wash and vignette over the game world. */}
      <div aria-hidden="true" className="bd-vignette absolute inset-0 z-10" />

      {introMounted && <AnimatedCatDecorations isLeaving={!introVisible} />}

      {introMounted && (
        <div className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center p-3 sm:p-6">
          <WelcomeCard
            isLeaving={!introVisible}
            onStart={handleStart}
            onResetProgress={
              hasSavedProgress ? handleResetProgress : undefined
            }
          />
        </div>
      )}

      {dialog?.kind === "confirm" && (
        <ConfirmStartDialog onConfirm={handleConfirm} />
      )}

      {dialog?.kind === "controls-tutorial" && (
        <ControlsTutorialDialog
          isTouchDevice={isTouchDevice}
          onStart={handleControlsTutorialContinue}
        />
      )}

      {dialog?.kind === "quiz" && quizSession && (
        <CheckpointQuizDialog
          questionIndex={quizSession.questionIndex}
          isCompleted={quizSession.phase === "completed"}
          onAnswer={handleQuizAnswer}
          onContinue={handleQuizContinue}
        />
      )}

      {dialog?.kind === "puzzle" && (
        <PuzzleGameDialog onComplete={handlePuzzleComplete} />
      )}

      {dialog?.kind === "game-over" && (
        <GameDialog
          id="birthday-game-over"
          title={birthdayConfig.gameOver.title}
          message={birthdayConfig.gameOver.message}
          aside={dialog.quip}
          actionLabel={birthdayConfig.gameOver.buttonLabel}
          onAction={handleRestart}
        />
      )}

      {dialog?.kind === "finish" && (
        <FinalBirthdayExperience
          quizResult={state.quizResult}
          // "Mainkan Lagi" is now a complete fresh start, not a level replay.
          onReplay={handleResetProgress}
          // The letter waits for finish.mp3 to play out. This is also true when
          // the sting cannot play at all, so a missing or blocked file never
          // leaves the letter unreachable.
          canOpenLetter={music.isFinishComplete}
          waitingSeconds={music.finishRemainingSeconds}
        />
      )}

      {/*
        Mounted from the start so the live region is in place before it fills.
        Sits below the top row so it can never run under the music control.
      */}
      <div
        role="status"
        aria-live="polite"
        className="pointer-events-none absolute inset-x-0 top-16 z-40 flex justify-center px-3"
      >
        {state.phase === "playing" && !bossRing.active && (
          <p className="bd-shadow-control flex items-center gap-2 rounded-xl border-2 border-bd-soft-pink bg-white/85 px-3 py-2 text-center text-xs font-semibold text-bd-warm-brown backdrop-blur-sm sm:px-4 sm:text-sm">
            <span aria-hidden="true" className="text-bd-deep-rose">
              ✦
            </span>
            {birthdayConfig.startedStatusText}
          </p>
        )}

        {state.phase === "playing" && bossRing.active && (
          <div
            className={`bd-shadow-control flex flex-col items-center gap-0.5 rounded-xl border-2 bg-white/90 px-3 py-2 text-center backdrop-blur-sm sm:px-4 ${
              bossRing.attempt === 2
                ? "border-bd-deep-rose"
                : "border-bd-coral"
            }`}
          >
            <p
              className={`flex items-center gap-2 font-bold text-bd-deep-rose ${
                // The last chance is louder than the first prompt, so it is
                // obvious the stakes just changed.
                bossRing.attempt === 2
                  ? "text-sm sm:text-base"
                  : "text-xs sm:text-sm"
              }`}
            >
              <span aria-hidden="true">
                {bossRing.attempt === 2 ? "⚠" : "⏱"}
              </span>
              {bossRing.attempt === 2
                ? birthdayConfig.boss.lastChanceTitle
                : birthdayConfig.boss.firstAttemptTitle}
            </p>
            <p className="text-[0.7rem] font-semibold text-bd-warm-brown sm:text-xs">
              {bossRing.attempt === 2
                ? birthdayConfig.boss.lastChanceInstruction
                : birthdayConfig.boss.firstAttemptInstruction}
            </p>
          </div>
        )}
      </div>

      {/* Top-left, opposite the music toggle so neither covers the other. */}
      <ThemeModeToggle mode={themeMode} onChange={handleThemeModeChange} />

      {music.isAvailable && music.isPlaying && (
        <MusicControl isMuted={music.isMuted} onToggle={music.toggleMute} />
      )}

      {isTouchDevice && !introMounted && (
        <TouchControls
          bridge={bridge}
          disabled={state.phase !== "playing"}
          showAction={bossRing.active}
        />
      )}
    </main>
  );
}
