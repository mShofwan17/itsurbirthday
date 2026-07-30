import { useEffect, useRef, useState } from "react";

import { birthdayConfig } from "@/config/birthday";
import { useFocusTrap } from "@/hooks/useFocusTrap";
import { usePuzzleImage } from "@/hooks/usePuzzleImage";
import type { PuzzleDifficulty } from "@/lib/puzzle";

import { PuzzleCompletion } from "./PuzzleCompletion";
import { PuzzleSetup } from "./PuzzleSetup";
import { PuzzleTutorialDialog } from "./PuzzleTutorialDialog";
import type { PuzzleAttemptStats } from "./SlidingPuzzleBoard";
import { SlidingPuzzleBoard } from "./SlidingPuzzleBoard";

/**
 * Which screen of the Checkpoint 2 flow is showing. Local to this dialog — the
 * outer reducer only needs to know the puzzle is open and when it's done.
 *
 * "tutorial" sits between "setup" and "playing": the board is already
 * generated and mounted (see the render below), just not interactive yet.
 * Reshuffling or restarting from within "playing" never leaves that stage, so
 * the tutorial only reappears when a genuinely new session starts — after
 * "Mulai Puzzle" from setup, or after Ganti Gambar / Ganti Level send the flow
 * back through setup again.
 */
type PuzzleStage = "setup" | "tutorial" | "playing" | "complete";

export type PuzzleOutcome = {
  readonly difficulty: PuzzleDifficulty;
  readonly imageSource: "default" | "custom";
};

type PuzzleGameDialogProps = {
  onComplete: (outcome: PuzzleOutcome) => void;
};

/**
 * The full Checkpoint 2 flow: pick a level and a picture, solve the board,
 * see it finished, continue. Nothing here reaches into Phaser or the outer
 * phase machine directly — `onComplete` is the only way out.
 */
export function PuzzleGameDialog({ onComplete }: PuzzleGameDialogProps) {
  const { puzzle } = birthdayConfig;

  const [stage, setStage] = useState<PuzzleStage>("setup");
  const [difficulty, setDifficulty] = useState<PuzzleDifficulty | null>(null);
  const [stats, setStats] = useState<PuzzleAttemptStats | null>(null);

  const dialogRef = useRef<HTMLDivElement>(null);
  const image = usePuzzleImage();
  const { reset: resetImage } = image;

  useFocusTrap(dialogRef, true);

  // The object URL only needs to live for this dialog's lifetime; leaving
  // Checkpoint 2 in any way revokes it.
  useEffect(() => resetImage, [resetImage]);

  const handleStart = () => {
    if (difficulty && image.state.status === "ready") {
      // The board gets generated now (see the render below) but stays
      // non-interactive until the tutorial's own "Mulai Puzzle" is pressed.
      setStage("tutorial");
    }
  };

  const handleTutorialStart = () => {
    setStage("playing");
  };

  const handleSolved = (attemptStats: PuzzleAttemptStats) => {
    setStats(attemptStats);
    setStage("complete");
  };

  const handleContinue = () => {
    if (image.state.status === "ready" && difficulty) {
      onComplete({ difficulty, imageSource: image.state.source });
    }
  };

  const headingId = "birthday-puzzle-title";
  const level = difficulty ? puzzle.levels[difficulty] : null;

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
        aria-labelledby={headingId}
        className="bd-shadow-card relative max-h-full w-full max-w-[38rem] overflow-y-auto rounded-[2rem] bg-linear-to-br from-bd-soft-pink via-white/80 to-bd-peach p-[3px]"
      >
        <div className="bd-card bd-pixel-frame rounded-[calc(2rem-3px)] bg-bd-cream/95 px-5 py-6 text-center backdrop-blur-md sm:px-8 sm:py-7">
          <p
            id={headingId}
            className="font-pixel text-[0.55rem] leading-relaxed text-bd-deep-rose sm:text-[0.62rem]"
          >
            {puzzle.title}
          </p>

          {stage === "setup" && (
            <>
              <p className="mt-2 text-xs text-bd-warm-brown/85">
                {puzzle.message}
              </p>
              <PuzzleSetup
                difficulty={difficulty}
                onSelectDifficulty={setDifficulty}
                imageState={image.state}
                onSelectDefault={image.selectDefault}
                onSelectFile={image.selectFile}
                onStart={handleStart}
              />
            </>
          )}

          {/*
            Mounted for both "tutorial" and "playing" — kept as one instance
            across that transition (rather than swapped for a second copy) so
            the board it already shuffled is exactly what becomes interactive
            once the tutorial closes, with no reshuffle in between.
          */}
          {(stage === "tutorial" || stage === "playing") &&
            level &&
            image.state.status === "ready" && (
              <SlidingPuzzleBoard
                grid={level}
                shuffleMoves={level.shuffleMoves}
                imageUrl={image.state.url}
                levelLabel={level.label}
                interactive={stage === "playing"}
                onSolved={handleSolved}
                onChangeImage={() => {
                  // Only the picture is cleared; the chosen level is kept.
                  image.reset();
                  setStage("setup");
                }}
                onChangeLevel={() => {
                  // Only the level is cleared; the prepared picture is kept.
                  setDifficulty(null);
                  setStage("setup");
                }}
              />
            )}

          {stage === "tutorial" && (
            <PuzzleTutorialDialog onStart={handleTutorialStart} />
          )}

          {stage === "complete" && image.state.status === "ready" && (
            <PuzzleCompletion
              imageUrl={image.state.url}
              stats={stats}
              onContinue={handleContinue}
            />
          )}
        </div>
      </div>
    </div>
  );
}
