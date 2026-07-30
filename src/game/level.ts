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

export const LEVEL_WIDTH = 9860;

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
 * It reads as one long journey in four legs:
 *
 *  - **Start → Checkpoint 1** (2580px): long intro walk · hole 120 · flat ·
 *    step up 70 · long safe walk · hole 130 · safe walk to the flag.
 *  - **Checkpoint 1 → Checkpoint 2** (2860px): hole 150 · flat · step up 80 ·
 *    safe walk · hole 125 · flat · step up 70 · safe walk to the flag.
 *  - **Checkpoint 2 → bat gauntlet** (2300px): hole 135 · flat · step up 70 ·
 *    a long, hole-free run carrying the regular bat encounters.
 *  - **Gauntlet → finish** (2100px): the flat "boss corridor" — the ambush
 *    trigger, the timing-ring wall, and the final run to the arch. Kept
 *    hole-free on purpose, so the timing-ring sequence is never complicated
 *    by a pit underfoot.
 *
 * Five holes (120–150px) and four raised sections (70–80px), all unchanged
 * from before the extension — only flat ground was appended past Checkpoint 2,
 * so every existing jump and hole keeps exactly the same tuning.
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
  { x: 6860, width: 900, surfaceY: GROUND_SURFACE_Y },
  { x: 7760, width: 1400, surfaceY: GROUND_SURFACE_Y },
  { x: 9160, width: 700, surfaceY: GROUND_SURFACE_Y },
];

/** Both checkpoints sit on flat ground, well clear of every hole edge. */
export const CHECKPOINT_XS: readonly number[] = [2700, 5560];

/** Checkpoint 1 runs the condition quiz; Checkpoint 2 runs the photo puzzle. */
export const CHECKPOINT_1_INDEX = 0;
export const CHECKPOINT_2_INDEX = 1;

/**
 * A retry puts the cat just past the flag it respawns at, rather than on top of
 * it, so it never re-enters the trigger it just came from.
 */
export const CHECKPOINT_RESPAWN_OFFSET = 70;

/**
 * World-space respawn points, one per checkpoint. Both land on the same flat
 * segment as their flag (2770 inside 2470–3090, 5630 inside 5305–5925), so a
 * respawning cat is always standing on solid ground at `GROUND_SURFACE_Y`.
 */
export const CHECKPOINT_RESPAWN_XS: readonly number[] = CHECKPOINT_XS.map(
  (x) => x + CHECKPOINT_RESPAWN_OFFSET,
);

export const FINISH_X = 9620;

/**
 * Enemy: a flying bat crossing the screen from right to left, locked to one of
 * three fixed lanes. Gravity is off and vertical velocity stays zero, so a bat
 * only ever travels along its lane — see `BirthdayLevelScene.spawnBat`.
 *
 * `high` is reserved for the final three-bat encounter: on its own it would be
 * unavoidable-free (a standing player is simply never in it), so it is only
 * interesting as part of the stacked trio.
 */
export type BatLane = "high" | "mid" | "low";

/** Only `mid` and `low` appear as regular enemies along the route. */
export type RegularBatLane = Exclude<BatLane, "high">;

export type BatEncounter = {
  /** The player crossing this x is what spawns the bat, off-screen right. */
  readonly triggerX: number;
  readonly lane: RegularBatLane;
};

/**
 * The regular bat encounters, hand-placed so both the bat and the player are
 * over flat ground for the whole approach — never above a hole or straddling a
 * raised step, so avoiding a bat is never also a precision jump.
 *
 * Lanes alternate so ducking and jumping are each practised repeatedly, well
 * before the final encounter combines them.
 */
export const BAT_ENCOUNTERS: readonly BatEncounter[] = [
  { triggerX: 600, lane: "low" },
  { triggerX: 1900, lane: "mid" },
  { triggerX: 2900, lane: "low" },
  { triggerX: 3400, lane: "mid" },
  { triggerX: 4150, lane: "low" },
  { triggerX: 4700, lane: "mid" },
  { triggerX: 6200, lane: "low" },
  { triggerX: 7000, lane: "mid" },
  { triggerX: 7450, lane: "low" },
];

/**
 * How far beyond the right edge of the *visible* area a bat is placed. Derived
 * from the live camera each spawn rather than fixed in world units, so a bat
 * always enters from off-screen no matter how wide the viewport is.
 */
export const BAT_OFFSCREEN_MARGIN = 90;

/**
 * Floors on the spawn distance, because "just off-screen" is not far enough on
 * a narrow viewport: at ~240px of half-view a bat would reach the cat in well
 * under a second, and the final trio would arrive before its own timing ring
 * had finished. Both are checked against the closing speed (bat 170 plus up to
 * the cat's own 230) so there is always time to react — and, for the trio, time
 * for the wall to go up and be flown into.
 */
export const BAT_MIN_APPROACH_DISTANCE = 520;
export const FINAL_BAT_MIN_APPROACH_DISTANCE = 780;

/** A bat is cleaned up once it has fallen this far behind the player. */
export const BAT_DESPAWN_MARGIN = 300;

/**
 * `bat.gif` — measured from the decoded first frame.
 *
 * The artwork occupies rows 36–459 and columns 27–451 of the 480x480 frame:
 * very nearly square (425x424) and almost filling it, with slightly uneven
 * padding (36 above, 20 below) that puts the artwork's centre 8px *below* the
 * frame's. Sizes and lanes are expressed against this content rather than the
 * frame, the same approach `PLAYER_STANDBY` takes for the cat, so a lane aims
 * at the visible bat instead of at its transparent box.
 */
export const BAT_ART = {
  frameWidth: 480,
  frameHeight: 480,
  contentX: 27,
  contentTop: 36,
  contentWidth: 425,
  contentHeight: 424,
} as const;

/** Uniform scale that renders the artwork at `contentWidth` px across. */
export const batScaleFor = (contentWidth: number): number =>
  contentWidth / BAT_ART.contentWidth;

/**
 * How far the artwork's centre sits *above* the sprite's centre, in frame
 * pixels — the padding is lopsided (179 above, 217 below), so this is what lets
 * a lane be aimed at the visible bat rather than at its frame.
 */
export const BAT_CONTENT_CENTER_RISE =
  BAT_ART.frameHeight / 2 - (BAT_ART.contentTop + BAT_ART.contentHeight / 2);

/**
 * Bat sizing, given as the width of the *visible* artwork. The scale is
 * uniform, so height follows from the content's own 425:424 ratio and the
 * sprite is never stretched — these are effectively square bats.
 *
 * Sized against the 84px-tall cat rather than pushed as large as possible. A
 * square bat much bigger than this cannot work: the whole jump/duck band is
 * only as tall as the cat, so an oversized bat makes the low and middle lanes
 * visually indistinguishable — which is the very thing that made it unclear
 * whether to jump or duck.
 *
 * The hitbox is ~70% of the artwork, which trims the wingtips and the frame's
 * padding so nothing registers a hit on near-transparent pixels.
 */
export const BAT_SIZE = {
  /** 72x72 of visible bat. */
  regular: { contentWidth: 70, hitboxWidth: 50 },
  /** The final trio is bigger — it is the set piece of the level. */
  final: { contentWidth: 84, hitboxWidth: 58 },
} as const;

/**
 * A lane's vertical geometry, in pixels above the ground surface.
 *
 * The artwork's centre and the collision box's centre are kept separate, since
 * a ground-hugging bat wants its box lower than the middle of its wingspan.
 * See `BirthdayLevelScene.spawnBat` for the offset maths.
 */
export type BatLaneGeometry = {
  /** Centre of the *visible* bat above the ground line. */
  readonly contentCenterOffset: number;
  readonly hitboxCenterOffset: number;
  readonly hitboxHeight: number;
};

/**
 * Clearance kept between the lowest bat's artwork and the ground, so it skims
 * the grass without ever clipping into it.
 */
export const BAT_GROUND_GAP = 8;

/**
 * The two lanes used along the route, tuned against `PLAYER_BODY` (82 tall,
 * standing), `PLAYER_DUCK_BODY` (34 tall, ducking) and the ~112px jump apex.
 * Both are measured up from the ground surface, never from a screen coordinate.
 *
 *  - **low** — artwork sits 8–80px up, so it visibly skims the grass with an
 *    8px gap and never clips into it. Box spans 19–69: inside both the standing
 *    and the ducking box, so the only way past is a jump — and the jump clears
 *    69px within 0.15s of leaving the ground, staying clear for ~0.5s.
 *  - **mid** — artwork 52–124px up, box 63–113. Clears the ducking box by 29px,
 *    which is comfortable rather than the near-miss a lower lane gives, and
 *    leaves 52px of open sky beneath the artwork so it plainly reads as
 *    something to duck under. Its box still overlaps the standing box by 19px,
 *    so failing to duck is reliably punished.
 */
export const REGULAR_BAT_LANES: Record<RegularBatLane, BatLaneGeometry> = {
  low: {
    // 8px ground gap + half of the 72px-tall artwork.
    contentCenterOffset: BAT_GROUND_GAP + 26,
    hitboxCenterOffset: BAT_GROUND_GAP + 26,
    hitboxHeight: 50,
  },
  mid: { contentCenterOffset: 92, hitboxCenterOffset: 92, hitboxHeight: 50 },
};

/**
 * The final trio's lanes, spread far further apart than the route's.
 *
 * They can afford to be: the trio is meant to be unsolvable by jumping or
 * ducking, so these lanes carry no duck/jump tuning — which frees them to be
 * spaced purely for legibility. At 84x84 of visible bat, centres at 50 / 150 /
 * 270 leave the three artworks spanning 8–92, 108–192 and 228–312, so there is
 * clear sky between each and they read unmistakably as three separate enemies.
 *
 * Still unavoidable without the wall: standing and ducking are both caught by
 * `low` (box 21–79), and a jump's apex box (112–194) runs into `mid` (121–179).
 * `high` (241–299) stays above the cat in every pose — it exists to be blocked.
 */
export const FINAL_BAT_LANES: Record<BatLane, BatLaneGeometry> = {
  low: {
    // 8px ground gap + half of the 84px-tall artwork.
    contentCenterOffset: BAT_GROUND_GAP + 42,
    hitboxCenterOffset: BAT_GROUND_GAP + 42,
    hitboxHeight: 58,
  },
  mid: { contentCenterOffset: 150, hitboxCenterOffset: 150, hitboxHeight: 58 },
  high: { contentCenterOffset: 270, hitboxCenterOffset: 270, hitboxHeight: 58 },
};

/** Crossing this x opens the final three-bat encounter. */
export const FINAL_ENCOUNTER_TRIGGER_X = 8000;

/** The three lanes the final encounter fills, top to bottom. */
export const FINAL_ENCOUNTER_LANES: readonly BatLane[] = ["high", "mid", "low"];

/**
 * Where the trio stops and hovers while the timing challenge runs.
 *
 * The two attempts together can last over four seconds, which no approach
 * distance can absorb — at 170px/s the bats would be long past the cat. So they
 * hold this far out instead, and only resume once the wall is up (to crash into
 * it) or once both attempts are spent (to reach the cat). The cat is frozen for
 * the same stretch, so the gap cannot be closed from either side.
 *
 * Derived from the viewport so the bats are always actually on screen when they
 * stop: pulled in from the view's edge, then clamped so a wide monitor does not
 * park them uselessly far away and a narrow phone still leaves room for the wall
 * and a visible crash.
 */
export const FINAL_BAT_STANDOFF = {
  min: 260,
  max: 420,
  /** Brought this far inside the right edge of the view. */
  viewMargin: 40,
} as const;

/**
 * The temporary three-level wall raised by a successful timing-ring press.
 *
 * Three stacked blocks of 108px reach 324px above the ground, clearing not just
 * the top of the `high` lane's box (299px) but its artwork too (312px) — so all
 * three bats crash into the wall rather than any of them sailing over, and none
 * appears to poke out above it. Roughly one block per lane: bottom covers `low`
 * (box 21–79), middle covers `mid` (121–179), top covers `high` (241–299).
 *
 * Those three blocks are the *colliders*, stacked exactly edge-to-edge so the
 * face is solid all the way up. The artwork is deliberately **not** three
 * sprites: see `BirthdayLevelScene.raiseWall`, which draws the whole column as
 * one tile sprite so there is no seam to see between levels.
 */
export const FINAL_WALL = {
  blockWidth: 56,
  blockHeight: 108,
  blockCount: 3,
  /**
   * How far the artwork is sunk below the ground line, so its base merges into
   * the existing grass instead of resting on top of it as a visible edge.
   */
  baseOverlap: 26,
  /** How long the column takes to rise up out of the ground. */
  riseMs: 260,
  /**
   * How far in front of the cat the wall goes up. Clear of the cat's own 31px
   * half-width plus the block's 28px, leaving a ~61px gap: unmistakably in
   * front, never overlapping the player's collider.
   */
  offsetFromPlayer: 120,
  /** Never closer than this, even when clamped away from a very close bat. */
  minOffsetFromPlayer: 96,
  /**
   * If a bat is somehow nearer than the preferred offset, the wall is pulled
   * back toward the cat by this much so it still goes up *in front of* the bat
   * rather than behind it.
   */
  clearanceFromBats: 90,
  /** How long the wall stands after the impact before it is removed. */
  removeAfterMs: 700,
} as const;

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

/**
 * Collision box, narrower than the art so the tail never snags an edge.
 *
 * Scaled down with `characterHeight` (98 → 84) so the cat sits in better
 * proportion to the ground, the bats and the route. The jump is untouched —
 * `jumpVelocity`/`gravity` still give a ~112px apex over a ~184px gap, which
 * keeps every hole (120–150) and step (70–80) exactly as forgiving as before.
 */
export const PLAYER_BODY = { width: 62, height: 82 } as const;

/**
 * Collision box while ducking — same width, shorter, anchored to the same
 * feet line as `PLAYER_BODY` (see `BirthdayLevelScene.updateDuckState`), which
 * is what lets a duck slip under a `mid` bat without changing where the cat
 * stands.
 */
export const PLAYER_DUCK_BODY = { width: 62, height: 34 } as const;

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
