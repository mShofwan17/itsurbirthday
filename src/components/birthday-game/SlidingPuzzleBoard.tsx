/* eslint-disable @next/next/no-img-element -- tiles and the reveal render a blob
   object URL produced in the browser, which next/image cannot optimise. */

import { useEffect } from "react";
import type { KeyboardEvent } from "react";

import { birthdayConfig } from "@/config/birthday";
import { useSlidingPuzzle } from "@/hooks/useSlidingPuzzle";
import { usePrefersReducedMotion } from "@/hooks/usePrefersReducedMotion";
import type { PuzzleDirection, PuzzleGrid } from "@/lib/puzzle";
import {
  EMPTY_TILE,
  columnOf,
  findEmptyPosition,
  formatElapsed,
  rowOf,
  tileBackgroundPosition,
} from "@/lib/puzzle";

/** How long the finished picture stays on screen before the success copy. */
const REVEAL_MS = 1400;
const REVEAL_MS_REDUCED = 350;

const ARROW_DIRECTIONS: Readonly<Record<string, PuzzleDirection>> = {
  ArrowUp: "up",
  ArrowDown: "down",
  ArrowLeft: "left",
  ArrowRight: "right",
};

export type PuzzleAttemptStats = {
  readonly moves: number;
  readonly elapsedSeconds: number;
};

type SlidingPuzzleBoardProps = {
  grid: PuzzleGrid;
  shuffleMoves: number;
  imageUrl: string;
  levelLabel: string;
  /**
   * False while the puzzle tutorial overlay sits on top of the (already
   * shuffled) board: no tile can move, the keyboard is ignored, and the
   * per-attempt clock is held at zero. Defaults to true for the normal
   * playing state.
   */
  interactive?: boolean;
  onSolved: (stats: PuzzleAttemptStats) => void;
  onChangeImage: () => void;
  onChangeLevel: () => void;
};

export function SlidingPuzzleBoard({
  grid,
  shuffleMoves,
  imageUrl,
  levelLabel,
  interactive = true,
  onSolved,
  onChangeImage,
  onChangeLevel,
}: SlidingPuzzleBoardProps) {
  const { puzzle } = birthdayConfig;
  const prefersReducedMotion = usePrefersReducedMotion();
  const {
    board,
    moves,
    elapsedSeconds,
    solved,
    isMovable,
    moveAt,
    moveDirection,
    reshuffle,
    restart,
  } = useSlidingPuzzle(grid, shuffleMoves, !interactive);

  // Solving reveals the whole picture first; the success copy follows.
  useEffect(() => {
    if (!solved) {
      return;
    }

    const timer = window.setTimeout(
      () => onSolved({ moves, elapsedSeconds }),
      prefersReducedMotion ? REVEAL_MS_REDUCED : REVEAL_MS,
    );
    return () => window.clearTimeout(timer);
  }, [solved, onSolved, moves, elapsedSeconds, prefersReducedMotion]);

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!interactive) {
      return;
    }
    const direction = ARROW_DIRECTIONS[event.key];
    if (!direction) {
      return;
    }
    event.preventDefault();
    moveDirection(direction);
  };

  const emptyPosition = findEmptyPosition(board);
  const tiles = board.flatMap((tileId, position) =>
    tileId === EMPTY_TILE ? [] : [{ tileId, position }],
  );

  return (
    <div className="mt-3">
      <p className="text-xs font-bold tracking-wide text-bd-deep-orange">
        {levelLabel} · {grid.columns}×{grid.rows}
      </p>

      <p className="mt-1 flex items-center justify-center gap-3 text-xs font-semibold text-bd-warm-brown">
        <span>
          {puzzle.movesLabel}: {moves}
        </span>
        <span aria-hidden="true" className="text-bd-coral">
          ♥
        </span>
        <span>
          {puzzle.timeLabel}: {formatElapsed(elapsedSeconds)}
        </span>
      </p>

      {/*
        Sized by whichever axis runs out first, so Hard scales down on a narrow
        or short screen instead of overflowing, and the 4:3 ratio always holds.
      */}
      <div
        onKeyDown={handleKeyDown}
        className="bd-puzzle-board relative mx-auto mt-3 overflow-hidden rounded-2xl border-2 border-bd-soft-pink bg-bd-cream"
      >
        {tiles.map(({ tileId, position }) => {
          const background = tileBackgroundPosition(tileId, grid);
          const movable = isMovable(position);

          return (
            <button
              key={tileId}
              type="button"
              disabled={!movable}
              onClick={() => moveAt(position)}
              aria-label={`${puzzle.tileLabel} ${tileId + 1}, ${
                movable ? puzzle.tileMovable : puzzle.tileLocked
              }`}
              style={{
                width: `${100 / grid.columns}%`,
                height: `${100 / grid.rows}%`,
                transform: `translate(${columnOf(position, grid) * 100}%, ${
                  rowOf(position, grid) * 100
                }%)`,
                backgroundImage: `url(${imageUrl})`,
                backgroundSize: `${grid.columns * 100}% ${grid.rows * 100}%`,
                backgroundPosition: `${background.x}% ${background.y}%`,
              }}
              className={`bd-puzzle-tile absolute left-0 top-0 ${
                movable ? "bd-puzzle-tile-movable cursor-pointer" : "cursor-default"
              }`}
            />
          );
        })}

        {/* The gap: keeps the grid spacing, shows no image, never clickable. */}
        {emptyPosition >= 0 && !solved && (
          <div
            aria-hidden="true"
            style={{
              width: `${100 / grid.columns}%`,
              height: `${100 / grid.rows}%`,
              transform: `translate(${columnOf(emptyPosition, grid) * 100}%, ${
                rowOf(emptyPosition, grid) * 100
              }%)`,
            }}
            className="bd-puzzle-empty absolute left-0 top-0 grid place-items-center"
          >
            <span className="text-lg text-bd-coral/40">♥</span>
          </div>
        )}

        {/* The finished picture, whole for a moment. */}
        {solved && (
          <div className="bd-puzzle-reveal absolute inset-0">
            <img
              src={imageUrl}
              alt=""
              draggable={false}
              className="size-full object-cover"
            />
            <span
              aria-hidden="true"
              className="bd-puzzle-celebrate absolute inset-0 grid place-items-center text-5xl"
            >
              💗
            </span>
          </div>
        )}
      </div>

      <p aria-live="polite" className="sr-only">
        {solved ? puzzle.solvedAnnouncement : ""}
      </p>

      <div className="mt-3 flex flex-wrap justify-center gap-2">
        <button
          type="button"
          onClick={reshuffle}
          disabled={solved || !interactive}
          className="bd-puzzle-action min-h-11 rounded-xl border-2 border-bd-soft-pink bg-white/85 px-3 text-xs font-bold text-bd-deep-rose transition duration-200 hover:border-bd-coral hover:bg-white focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-bd-warm-brown disabled:opacity-50"
        >
          {puzzle.shuffleLabel}
        </button>
        <button
          type="button"
          onClick={restart}
          disabled={solved || !interactive}
          className="bd-puzzle-action min-h-11 rounded-xl border-2 border-bd-soft-pink bg-white/85 px-3 text-xs font-bold text-bd-deep-rose transition duration-200 hover:border-bd-coral hover:bg-white focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-bd-warm-brown disabled:opacity-50"
        >
          {puzzle.resetLabel}
        </button>
        <button
          type="button"
          onClick={onChangeImage}
          disabled={solved || !interactive}
          className="bd-puzzle-action min-h-11 rounded-xl border-2 border-bd-soft-pink bg-white/85 px-3 text-xs font-bold text-bd-warm-brown transition duration-200 hover:border-bd-coral hover:bg-white focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-bd-warm-brown disabled:opacity-50"
        >
          {puzzle.changeImageLabel}
        </button>
        <button
          type="button"
          onClick={onChangeLevel}
          disabled={solved || !interactive}
          className="bd-puzzle-action min-h-11 rounded-xl border-2 border-bd-soft-pink bg-white/85 px-3 text-xs font-bold text-bd-warm-brown transition duration-200 hover:border-bd-coral hover:bg-white focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-bd-warm-brown disabled:opacity-50"
        >
          {puzzle.changeLevelLabel}
        </button>
      </div>
    </div>
  );
}
