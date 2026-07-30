/**
 * World-space design of the single Phase 2 level, plus the sprite geometry that
 * was measured from the source artwork.
 *
 * Everything here is in fixed world units. The camera zooms so that a constant
 * slice of the world is visible on every screen, which is what keeps jump
 * distances identical on a phone and on a desktop.
 */

/** World height the camera tries to show; drives the zoom. */
export const DESIGN_VIEW_HEIGHT = 540;

/** Never show less world than this horizontally, so portrait stays playable. */
export const MIN_VIEW_WIDTH = 480;

export const CAMERA = {
  /** Puts the ground line ~78% down the view instead of dead centre. */
  verticalBias: 0.28,
  /** Horizontal follow smoothing. */
  lerp: 0.16,
  minZoom: 0.45,
  maxZoom: 2.2,
} as const;

/** The y of the walkable surface for flat ground. */
export const GROUND_SURFACE_Y = 400;

export const LEVEL_WIDTH = 7600;

/** Falling past this ends the run. */
export const DEATH_Y = GROUND_SURFACE_Y + 340;

export type GroundSegment = {
  readonly x: number;
  readonly width: number;
  readonly surfaceY: number;
};

/**
 * The level is described purely as solid segments — the gaps *between* them are
 * the holes, so a hole can never accidentally get a collision body.
 *
 * It reads as one long journey in three legs:
 *
 *  - **Start → Checkpoint 1** (2580px): long intro walk · hole 120 · flat ·
 *    step up 70 · long safe walk · hole 130 · safe walk to the flag.
 *  - **Checkpoint 1 → Checkpoint 2** (2860px): hole 150 · flat · step up 80 ·
 *    safe walk · hole 125 · flat · step up 70 · safe walk to the flag.
 *  - **Checkpoint 2 → finish** (1800px): hole 135 · flat · step up 70 · final
 *    run to the arch.
 *
 * Five holes (120–150px) and four raised sections (70–80px). Every gap is under
 * the ~184px the configured jump covers and every step under its ~107px apex,
 * so nothing here is a precision jump.
 */
export const GROUND_SEGMENTS: readonly GroundSegment[] = [
  { x: 0, width: 900, surfaceY: GROUND_SURFACE_Y },
  { x: 1020, width: 460, surfaceY: GROUND_SURFACE_Y },
  { x: 1480, width: 340, surfaceY: GROUND_SURFACE_Y - 70 },
  { x: 1820, width: 520, surfaceY: GROUND_SURFACE_Y },
  { x: 2470, width: 620, surfaceY: GROUND_SURFACE_Y },
  { x: 3240, width: 420, surfaceY: GROUND_SURFACE_Y },
  { x: 3660, width: 320, surfaceY: GROUND_SURFACE_Y - 80 },
  { x: 3980, width: 480, surfaceY: GROUND_SURFACE_Y },
  { x: 4585, width: 420, surfaceY: GROUND_SURFACE_Y },
  { x: 5005, width: 300, surfaceY: GROUND_SURFACE_Y - 70 },
  { x: 5305, width: 620, surfaceY: GROUND_SURFACE_Y },
  { x: 6060, width: 500, surfaceY: GROUND_SURFACE_Y },
  { x: 6560, width: 300, surfaceY: GROUND_SURFACE_Y - 70 },
  { x: 6860, width: 740, surfaceY: GROUND_SURFACE_Y },
];

/** Both checkpoints sit on flat ground, well clear of every hole edge. */
export const CHECKPOINT_XS: readonly number[] = [2700, 5560];

/** Checkpoint 1 runs the condition quiz; Checkpoint 2 runs the photo puzzle. */
export const CHECKPOINT_1_INDEX = 0;
export const CHECKPOINT_2_INDEX = 1;

export const FINISH_X = 7360;

/** Depth of each segment's static body — deep enough that nothing tunnels. */
export const GROUND_COLLIDER_DEPTH = 90;

/**
 * Slab cut out of `ground.png` and repeated as the terrain.
 *
 * `ground.png` is one floating island on a transparent canvas, not a seamless
 * tile. This slab was measured so that both edge columns share the same
 * grass-top row (invisible seams), every column is opaque past the slab's
 * bottom, and both dimensions are powers of two — Phaser rescales a
 * non-power-of-two TileSprite frame under WebGL, which would distort the art.
 */
export const GROUND_SLAB = { x: 513, y: 284, width: 1024, height: 512 } as const;

/** Average grass-surface row inside the slab. */
export const GROUND_SURFACE_ROW = 9;

/** Kept at/below 1 so the slab never repeats *vertically* inside a band. */
export const GROUND_TILE_SCALE = 0.36;

export const GROUND_BAND_HEIGHT = GROUND_SLAB.height * GROUND_TILE_SCALE;

export const GROUND_GRASS_OFFSET = GROUND_SURFACE_ROW * GROUND_TILE_SCALE;

/**
 * Flat dirt painted under each band so that no amount of zoom-out can reveal
 * sky beneath solid ground. Sampled from the bottom of the ground artwork.
 */
export const GROUND_FILL_DEPTH = 900;
export const GROUND_FILL_COLOR = "#302116";

/** `cat-orange-standby.png`: 1018x764, cat drawn inside x 100..910, y 70..721. */
export const PLAYER_STANDBY = {
  frameWidth: 1018,
  frameHeight: 764,
  contentX: 100,
  contentTop: 70,
  contentWidth: 811,
  contentHeight: 652,
  feetRow: 721,
} as const;

/**
 * `generated/cat-walk-sheet.png` — built from `docs/cat-walk.gif`.
 *
 * The GIF walks the cat *across* its own canvas and contains only three unique
 * poses, played as a ping-pong. The generated sheet holds those three poses
 * re-aligned (content centred horizontally, feet on the bottom edge) so the
 * cycle animates in place; `sequence` reproduces the original ping-pong order
 * and `fps` its original 100/9 fps timing.
 */
export const PLAYER_WALK = {
  frameWidth: 560,
  frameHeight: 440,
  contentHeight: 436,
  sequence: [0, 1, 2, 2, 1, 0],
  fps: 11,
} as const;

/** Collision box, narrower than the art so the tail never snags an edge. */
export const PLAYER_BODY = { width: 72, height: 96 } as const;

/** Extra forgiveness: jump still works this long after leaving the ground. */
export const COYOTE_MS = 110;

/**
 * `generated/flag-sheet.png` — built from `docs/flag.gif`.
 *
 * The GIF is 299 frames at 50fps: an unfurling intro followed by a wave that
 * loops exactly every 60 frames. The sheet holds one full wave cycle sampled to
 * 12 frames, cropped to the steady-state bounds, so it loops seamlessly at the
 * original speed. The origin sits on the pole's base.
 */
export const FLAG = {
  frameWidth: 355,
  frameHeight: 463,
  frameCount: 12,
  fps: 10,
  originX: 231.5 / 355,
  displayHeight: 140,
} as const;

/** Interaction zone in front of each flag and the finish arch. */
export const TRIGGER_ZONE = { width: 44, height: 150 } as const;
