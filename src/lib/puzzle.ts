/**
 * Pure sliding-puzzle logic. No React, no DOM — everything here is a plain
 * function over an immutable board, which keeps the rules testable and keeps
 * puzzle behaviour completely out of the Phaser scene.
 */

export type PuzzleDifficulty = "easy" | "medium" | "hard";

export type PuzzleImageSource = "default" | "custom";

export type PuzzleGrid = {
  readonly columns: number;
  readonly rows: number;
  readonly totalPositions: number;
};

/** Marks the single empty position on the board. */
export const EMPTY_TILE = -1;

/**
 * Positions → tile id. `board[p] === t` means tile `t` currently sits at
 * position `p`, and `EMPTY_TILE` marks the gap.
 *
 * A tile's id is also its *home* position, which makes the solved check a
 * simple identity comparison and lets a tile find its slice of the image
 * without carrying any extra state.
 */
export type PuzzleBoard = readonly number[];

export type PuzzleDirection = "up" | "down" | "left" | "right";

/**
 * Guards against a grid whose declared total disagrees with its own dimensions,
 * so a mistyped config surfaces as a friendly message instead of a broken board.
 */
export const isValidGrid = (grid: PuzzleGrid): boolean =>
  Number.isInteger(grid.columns) &&
  Number.isInteger(grid.rows) &&
  grid.columns >= 2 &&
  grid.rows >= 2 &&
  grid.columns * grid.rows === grid.totalPositions;

export const columnOf = (position: number, grid: PuzzleGrid): number =>
  position % grid.columns;

export const rowOf = (position: number, grid: PuzzleGrid): number =>
  Math.floor(position / grid.columns);

/** The gap's home is the last position, so a solved board reads 0,1,2,…,empty. */
export const createSolvedBoard = (grid: PuzzleGrid): PuzzleBoard => {
  const size = grid.columns * grid.rows;
  const board = Array.from({ length: size }, (_, index) => index);
  board[size - 1] = EMPTY_TILE;
  return board;
};

export const isSolved = (board: PuzzleBoard): boolean =>
  board.every((tile, position) =>
    position === board.length - 1 ? tile === EMPTY_TILE : tile === position,
  );

export const findEmptyPosition = (board: PuzzleBoard): number =>
  board.indexOf(EMPTY_TILE);

/** Orthogonal neighbours only — diagonals are never adjacent. */
export const adjacentPositions = (
  position: number,
  grid: PuzzleGrid,
): readonly number[] => {
  const column = columnOf(position, grid);
  const row = rowOf(position, grid);
  const neighbours: number[] = [];

  if (row > 0) {
    neighbours.push(position - grid.columns);
  }
  if (row < grid.rows - 1) {
    neighbours.push(position + grid.columns);
  }
  if (column > 0) {
    neighbours.push(position - 1);
  }
  if (column < grid.columns - 1) {
    neighbours.push(position + 1);
  }

  return neighbours;
};

export const canMove = (
  board: PuzzleBoard,
  position: number,
  grid: PuzzleGrid,
): boolean => {
  if (position < 0 || position >= board.length) {
    return false;
  }
  if (board[position] === EMPTY_TILE) {
    return false;
  }
  return adjacentPositions(position, grid).includes(findEmptyPosition(board));
};

/** Slides the tile at `position` into the gap, or returns null if it cannot. */
export const moveTile = (
  board: PuzzleBoard,
  position: number,
  grid: PuzzleGrid,
): PuzzleBoard | null => {
  if (!canMove(board, position, grid)) {
    return null;
  }

  const empty = findEmptyPosition(board);
  const next = [...board];
  next[empty] = board[position];
  next[position] = EMPTY_TILE;
  return next;
};

/**
 * Which tile slides for an arrow press: to send a tile *right*, the tile on the
 * gap's left is the one that has to move.
 */
export const positionForDirection = (
  board: PuzzleBoard,
  grid: PuzzleGrid,
  direction: PuzzleDirection,
): number | null => {
  const empty = findEmptyPosition(board);
  if (empty < 0) {
    return null;
  }

  const column = columnOf(empty, grid);
  const row = rowOf(empty, grid);

  switch (direction) {
    case "right":
      return column > 0 ? empty - 1 : null;
    case "left":
      return column < grid.columns - 1 ? empty + 1 : null;
    case "down":
      return row > 0 ? empty - grid.columns : null;
    case "up":
      return row < grid.rows - 1 ? empty + grid.columns : null;
  }
};

/**
 * Shuffles by walking the gap through a sequence of *legal* moves from the
 * solved board.
 *
 * That is the whole solvability argument: every reachable state is reachable
 * back, so the result is always solvable — unlike a random permutation, half of
 * which are not. The walk also avoids stepping straight back where it came
 * from, so it does not undo itself, and a shuffle that happens to land on the
 * solved board is nudged off it.
 */
export const shuffleBoard = (
  grid: PuzzleGrid,
  moveCount: number,
  random: () => number = Math.random,
): PuzzleBoard => {
  let board = createSolvedBoard(grid);
  let cameFrom = -1;

  const step = (avoid: number): void => {
    const empty = findEmptyPosition(board);
    const neighbours = adjacentPositions(empty, grid);
    const forward = neighbours.filter((position) => position !== avoid);
    const pool = forward.length > 0 ? forward : neighbours;
    if (pool.length === 0) {
      return;
    }

    const chosen = pool[Math.floor(random() * pool.length)];
    const next = moveTile(board, chosen, grid);
    if (next) {
      cameFrom = empty;
      board = next;
    }
  };

  for (let index = 0; index < moveCount; index += 1) {
    step(cameFrom);
  }

  // Never hand back a board that is already finished.
  for (let guard = 0; isSolved(board) && guard < 32; guard += 1) {
    step(-1);
  }

  return board;
};

/**
 * `background-position` for a tile's home slice, as percentages, paired with a
 * `background-size` of `columns*100% rows*100%`. One shared image, no
 * duplication, and the browser does the sampling.
 */
export const tileBackgroundPosition = (
  tileId: number,
  grid: PuzzleGrid,
): { readonly x: number; readonly y: number } => ({
  x:
    grid.columns > 1
      ? (columnOf(tileId, grid) / (grid.columns - 1)) * 100
      : 0,
  y: grid.rows > 1 ? (rowOf(tileId, grid) / (grid.rows - 1)) * 100 : 0,
});

export const formatElapsed = (totalSeconds: number): string => {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const minutes = Math.floor(safe / 60);
  const seconds = safe % 60;
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
};
