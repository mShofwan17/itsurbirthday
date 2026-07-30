"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import type { PuzzleBoard, PuzzleDirection, PuzzleGrid } from "@/lib/puzzle";
import {
  canMove,
  isSolved,
  moveTile,
  positionForDirection,
  shuffleBoard,
} from "@/lib/puzzle";

/** Matches the tile transition in the markup, so slides never overlap. */
const MOVE_LOCK_MS = 130;

export type SlidingPuzzle = {
  readonly board: PuzzleBoard;
  readonly moves: number;
  readonly elapsedSeconds: number;
  readonly solved: boolean;
  readonly locked: boolean;
  readonly isMovable: (position: number) => boolean;
  readonly moveAt: (position: number) => void;
  readonly moveDirection: (direction: PuzzleDirection) => void;
  /** New solvable arrangement. */
  readonly reshuffle: () => void;
  /** Back to the arrangement this attempt started from. */
  readonly restart: () => void;
};

type Attempt = {
  readonly board: PuzzleBoard;
  /** Bumped on every new attempt so the timer restarts cleanly. */
  readonly generation: number;
};

/**
 * Owns one attempt at a board: the arrangement, the move count, the clock and
 * the short lock that stops two tiles sliding at once.
 *
 * The rules themselves live in `src/lib/puzzle.ts`; this only sequences them.
 *
 * @param paused Freezes the board while true: no tile can move, and the clock
 *   does not start or advance. Used while the tutorial overlay sits on top of
 *   an already-shuffled board, before the player has been told the rules.
 */
export function useSlidingPuzzle(
  grid: PuzzleGrid,
  shuffleMoves: number,
  paused = false,
): SlidingPuzzle {
  const [attempt, setAttempt] = useState<Attempt>(() => ({
    board: shuffleBoard(grid, shuffleMoves),
    generation: 0,
  }));
  const [board, setBoard] = useState<PuzzleBoard>(attempt.board);
  const [moves, setMoves] = useState(0);
  const [locked, setLocked] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);

  const lockTimerRef = useRef<number | null>(null);
  // Set from an effect rather than at render time: `Date.now()` is impure and
  // must not run during render.
  const startedAtRef = useRef(0);

  const solved = useMemo(() => isSolved(board), [board]);

  const clearLockTimer = useCallback(() => {
    if (lockTimerRef.current !== null) {
      window.clearTimeout(lockTimerRef.current);
      lockTimerRef.current = null;
    }
  }, []);

  useEffect(() => clearLockTimer, [clearLockTimer]);

  // The clock runs until the picture is whole, then stops where it stopped.
  // While paused (the tutorial overlay is up) it does not start at all, so a
  // player reading the instructions is never charged time they didn't play.
  useEffect(() => {
    if (paused) {
      return;
    }

    // First *unpaused* moment sets the start time — not at render time, since
    // reading the clock during render would be an impure render.
    if (startedAtRef.current === 0) {
      startedAtRef.current = Date.now();
    }

    if (solved) {
      return;
    }

    const interval = window.setInterval(() => {
      setElapsedSeconds(
        Math.floor((Date.now() - startedAtRef.current) / 1000),
      );
    }, 1000);

    return () => window.clearInterval(interval);
  }, [paused, solved, attempt.generation]);

  const beginAttempt = useCallback((next: PuzzleBoard) => {
    clearLockTimer();
    startedAtRef.current = Date.now();
    setAttempt((current) => ({
      board: next,
      generation: current.generation + 1,
    }));
    setBoard(next);
    setMoves(0);
    setLocked(false);
    setElapsedSeconds(0);
  }, [clearLockTimer]);

  const moveAt = useCallback(
    (position: number) => {
      // Paused (tutorial open), mid-transition, finished, or an illegal tile:
      // nothing happens.
      if (paused || locked || solved) {
        return;
      }

      const next = moveTile(board, position, grid);
      if (!next) {
        return;
      }

      setBoard(next);
      setMoves((current) => current + 1);
      setLocked(true);
      clearLockTimer();
      lockTimerRef.current = window.setTimeout(
        () => setLocked(false),
        MOVE_LOCK_MS,
      );
    },
    [board, clearLockTimer, grid, locked, paused, solved],
  );

  const moveDirection = useCallback(
    (direction: PuzzleDirection) => {
      const position = positionForDirection(board, grid, direction);
      if (position !== null) {
        moveAt(position);
      }
    },
    [board, grid, moveAt],
  );

  const isMovable = useCallback(
    (position: number) => !paused && !solved && canMove(board, position, grid),
    [board, grid, paused, solved],
  );

  const reshuffle = useCallback(() => {
    beginAttempt(shuffleBoard(grid, shuffleMoves));
  }, [beginAttempt, grid, shuffleMoves]);

  const restart = useCallback(() => {
    beginAttempt(attempt.board);
  }, [attempt.board, beginAttempt]);

  return {
    board,
    moves,
    elapsedSeconds,
    solved,
    locked,
    isMovable,
    moveAt,
    moveDirection,
    reshuffle,
    restart,
  };
}
