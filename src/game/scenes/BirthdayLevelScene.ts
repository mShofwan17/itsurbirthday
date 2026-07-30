import Phaser from "phaser";

import { birthdayAssets, birthdayConfig, birthdayTheme } from "@/config/birthday";
import type { BirthdayThemeMode } from "@/lib/themeStorage";
import { DEFAULT_THEME_MODE } from "@/lib/themeStorage";

import type { GameBridge, SceneController, TimingAttempt } from "../bridge";
import type { BatLane, BatLaneGeometry, RegularBatLane } from "../level";
import {
  BAT_CONTENT_CENTER_RISE,
  BAT_DESPAWN_MARGIN,
  BAT_ENCOUNTERS,
  BAT_MIN_APPROACH_DISTANCE,
  BAT_OFFSCREEN_MARGIN,
  BAT_SIZE,
  batScaleFor,
  CAMERA,
  CHECKPOINT_1_INDEX,
  CHECKPOINT_2_INDEX,
  CHECKPOINT_RESPAWN_XS,
  CHECKPOINT_XS,
  COYOTE_MS,
  DEATH_Y,
  DESIGN_VIEW_HEIGHT,
  FINAL_BAT_LANES,
  FINAL_BAT_MIN_APPROACH_DISTANCE,
  FINAL_BAT_STANDOFF,
  FINAL_ENCOUNTER_LANES,
  FINAL_ENCOUNTER_TRIGGER_X,
  FINAL_WALL,
  FINISH_X,
  FLAG,
  REGULAR_BAT_LANES,
  GROUND_BAND_HEIGHT,
  GROUND_COLLIDER_DEPTH,
  GROUND_FILL_COLOR,
  GROUND_FILL_DEPTH,
  GROUND_GRASS_OFFSET,
  GROUND_SEGMENTS,
  GROUND_SLAB,
  GROUND_SURFACE_Y,
  GROUND_TILE_SCALE,
  LEVEL_WIDTH,
  MIN_VIEW_WIDTH,
  PLAYER_BODY,
  PLAYER_DUCK_BODY,
  PLAYER_STANDBY,
  PLAYER_WALK,
  TRIGGER_ZONE,
} from "../level";

const TEXTURE = {
  /** Both skies are loaded up front so switching never waits on a download. */
  skyDay: "birthday-sky-day",
  skyNight: "birthday-sky-night",
  ground: "birthday-ground",
  groundTile: "birthday-ground-tile",
  playerStandby: "birthday-player-standby",
  playerWalk: "birthday-player-walk",
  flag: "birthday-flag",
  heart: "birthday-heart",
  bat: "birthday-bat",
  spark: "birthday-spark",
} as const;

const ANIM = {
  playerWalk: "birthday-player-walk-anim",
  flag: "birthday-flag-anim",
} as const;

const DEPTH = {
  sky: 0,
  /**
   * The temporary wall, deliberately *under* both the ground band and the dirt
   * fill. Above the surface nothing is drawn, so the column shows normally;
   * below it, the terrain covers the buried part completely. That is what lets
   * the wall rise up out of the soil with no mask and no visible overhang.
   */
  wall: 3,
  groundFill: 5,
  ground: 10,
  finish: 12,
  flag: 14,
  decor: 15,
  bat: 18,
  player: 20,
  particles: 25,
  ui: 30,
} as const;

/** Visual pose of the character. Physics never depends on this. */
type PlayerVisualState =
  | "idle"
  | "walking"
  | "jumping"
  | "falling"
  | "ducking"
  | "dead";

type DynamicRectangle = Phaser.GameObjects.Rectangle & {
  body: Phaser.Physics.Arcade.Body;
};

type StaticRectangle = Phaser.GameObjects.Rectangle & {
  body: Phaser.Physics.Arcade.StaticBody;
};

type PlayerKeys = Record<
  "left" | "right" | "up" | "a" | "d" | "w" | "space" | "down" | "s" | "f",
  Phaser.Input.Keyboard.Key
>;

/** Keys captured while playing, so they never scroll the page or hit a button. */
const CAPTURED_KEYS = [
  Phaser.Input.Keyboard.KeyCodes.LEFT,
  Phaser.Input.Keyboard.KeyCodes.RIGHT,
  Phaser.Input.Keyboard.KeyCodes.UP,
  Phaser.Input.Keyboard.KeyCodes.SPACE,
  Phaser.Input.Keyboard.KeyCodes.DOWN,
  Phaser.Input.Keyboard.KeyCodes.F,
];

/** One flying enemy: a physics sprite plus the lane it is locked to. */
type BatEnemy = {
  readonly sprite: Phaser.Physics.Arcade.Sprite;
  readonly lane: BatLane;
};

/**
 * The final three-bat encounter, in order:
 *
 *  - `inactive`      — not started, or cleanly reset and ready to arm again.
 *  - `approaching`   — the trio is flying in and has not yet reached its
 *                      standoff distance; no ring yet.
 *  - `first-attempt` — the bats are holding position, the cat is locked in
 *                      place, and the normal-difficulty ring is running.
 *  - `second-attempt`— the first go was missed. "Last Chance!" is up and, after
 *                      a beat, a slower and much wider ring runs.
 *  - `wall-rising`   — a press landed; the column is rising and the bats have
 *                      resumed, heading into it.
 *  - `impact`        — the bats have crashed into the wall and been removed.
 *  - `completed`     — wall cleared, speed restored, the finish line unlocked.
 *  - `failed`        — both attempts spent. The bats resume toward the cat, and
 *                      the collision ends the run in the usual way.
 *
 * The finish trigger is enabled only in `completed`, which is what keeps the
 * finish line unreachable until the encounter is genuinely resolved.
 */
type FinalEnemyState =
  | "inactive"
  | "approaching"
  | "first-attempt"
  | "second-attempt"
  | "wall-rising"
  | "impact"
  | "completed"
  | "failed";

/**
 * Where the timing ring is drawn, above the ground line. Well clear of the
 * cat's head (96px) and of the `high` lane (204px), so it never reads as part
 * of the obstacle it is asking about.
 */
const RING_HEIGHT_ABOVE_GROUND = 250;

const toColor = (hex: string): number =>
  Phaser.Display.Color.HexStringToColor(hex).color;

/**
 * The whole Phase 2 level: sky, repeating terrain with holes and steps, the
 * playable cat, two checkpoint flags and the finish arch.
 *
 * The scene runs continuously — before the player confirms the adventure it
 * simply sits with gameplay switched off, which is what keeps the welcome
 * screen's idle backdrop working. Everything the UI needs to know leaves
 * through `GameBridge`; everything the UI can ask for arrives the same way.
 */
export class BirthdayLevelScene extends Phaser.Scene {
  static readonly KEY = "BirthdayLevelScene";

  private readonly bridge: GameBridge;

  private themeMode: BirthdayThemeMode = DEFAULT_THEME_MODE;
  private sky?: Phaser.GameObjects.Image;
  private fallback?: Phaser.GameObjects.Graphics;

  private playerBody!: DynamicRectangle;
  private playerSprite!: Phaser.GameObjects.Sprite;

  private keys?: PlayerKeys;

  private readonly checkpointZones: StaticRectangle[] = [];
  private finishZone?: StaticRectangle;

  private gameplayActive = false;
  private isDead = false;
  /** Checkpoints already fired this run; cleared by a level restart. */
  private completedCheckpoints = new Set<number>();
  /**
   * Checkpoints whose outcome is saved outside the session (Checkpoint 1's
   * quiz). These survive a restart, so a finished quiz never reopens.
   */
  private durableCheckpoints: ReadonlySet<number> = new Set();
  private finishTriggered = false;

  /** -1 facing left, 1 facing right. The artwork is drawn facing right. */
  private facing: 1 | -1 = 1;
  private visualState: PlayerVisualState = "idle";
  private standbyScale = 1;
  private walkScale = 1;

  private hasWalkAnimation = false;

  private jumpHeld = false;
  private isDucking = false;
  private lastGroundedAt = Number.NEGATIVE_INFINITY;

  private cameraCenterX = 0;
  private cameraCenterY = 0;

  // -------------------------------------------------------------- enemies

  private batGroup!: Phaser.Physics.Arcade.Group;
  private bats: BatEnemy[] = [];
  /** Indexes into `BAT_ENCOUNTERS` already spawned this run. */
  private readonly firedEncounters = new Set<number>();

  // ------------------------------------------------------- final encounter

  private finalState: FinalEnemyState = "inactive";
  /** The three ambush bats, tracked apart from `bats` so the wall knows them. */
  private finalBats: BatEnemy[] = [];
  private attempt: TimingAttempt = 1;
  /**
   * When the current attempt's ring starts sweeping. Set ahead of `time.now` to
   * build in the lead-in, so no timer is needed to open a ring — which is what
   * makes a duplicate ring structurally impossible.
   */
  private ringStartedAt = 0;
  private fHeld = false;
  private ringGraphics?: Phaser.GameObjects.Graphics;

  /**
   * The temporary wall: three stacked static colliders, and a single tile sprite
   * drawn over all of them so the column has no internal seam.
   */
  private wallGroup!: Phaser.Physics.Arcade.StaticGroup;
  private wallVisual?: Phaser.GameObjects.GameObject;
  private wallRiseTween?: Phaser.Tweens.Tween;
  private wallPlayerCollider?: Phaser.Physics.Arcade.Collider;
  /** Guards the impact so three bats hitting the wall still boom exactly once. */
  private wallImpactHandled = false;

  constructor(bridge: GameBridge) {
    super(BirthdayLevelScene.KEY);
    this.bridge = bridge;
  }

  preload(): void {
    this.load.image(TEXTURE.skyDay, birthdayAssets.skyBackgrounds.day);
    this.load.image(TEXTURE.skyNight, birthdayAssets.skyBackgrounds.night);
    this.load.image(TEXTURE.ground, birthdayAssets.ground);
    this.load.image(TEXTURE.playerStandby, birthdayAssets.playerStandby);
    this.load.spritesheet(TEXTURE.playerWalk, birthdayAssets.playerWalkSheet, {
      frameWidth: PLAYER_WALK.frameWidth,
      frameHeight: PLAYER_WALK.frameHeight,
    });
    this.load.spritesheet(TEXTURE.flag, birthdayAssets.flagSheet, {
      frameWidth: FLAG.frameWidth,
      frameHeight: FLAG.frameHeight,
    });
    this.load.image(TEXTURE.bat, birthdayAssets.batFly);
  }

  create(): void {
    const { characterHeight, gravity } = birthdayConfig.gameplay;

    this.standbyScale = characterHeight / PLAYER_STANDBY.contentHeight;
    this.walkScale = characterHeight / PLAYER_WALK.contentHeight;

    this.physics.world.gravity.y = gravity;
    // Left and right are solid so the player cannot leave the level sideways;
    // the floor is open on purpose, because falling out is how you lose.
    this.physics.world.setBounds(0, -800, LEVEL_WIDTH, 3000);
    this.physics.world.setBoundsCollision(true, true, false, false);

    // Order matters only for dependencies, never for draw order — every object
    // sets an explicit depth.
    this.createBackground();
    this.ensureHeartTexture();
    this.ensureSparkTexture();
    this.ensureBatTexture();
    this.ensurePlayerTexture();
    this.createAnimations();
    this.createPlayerBody();
    this.createTerrain();
    this.createPlayerSprite();
    this.createCheckpoints();
    this.createFinish();
    this.createEnemies();
    this.registerKeys();

    // A fresh scene always opens at the very start of the level, whatever
    // progress is saved — respawning at a checkpoint is a *retry* behaviour.
    this.resetPlayer(birthdayConfig.gameplay.startX);
    this.layout();
    // Gameplay stays off until React confirms; physics is paused, so the cat
    // simply stands still as the welcome-screen backdrop.
    this.applyGameplayActive(false);

    this.scale.on(Phaser.Scale.Events.RESIZE, this.layout, this);

    const controller: SceneController = {
      setGameplayActive: (active) => this.applyGameplayActive(active),
      restartLevel: () => this.restartLevel(),
      setCompletedCheckpoints: (indexes) =>
        this.applyCompletedCheckpoints(indexes),
      setThemeMode: (mode) => this.applyThemeMode(mode),
    };
    this.bridge.attachScene(controller);

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off(Phaser.Scale.Events.RESIZE, this.layout, this);
      this.input.keyboard?.removeCapture(CAPTURED_KEYS);
      this.input.keyboard?.removeAllKeys(true);
      this.bridge.detachScene(controller);
    });
  }

  // ---------------------------------------------------------------- creation

  /** The texture key for a mode, falling back to whichever sky did load. */
  private skyTextureFor(mode: BirthdayThemeMode): string | null {
    const preferred = mode === "night" ? TEXTURE.skyNight : TEXTURE.skyDay;
    if (this.textures.exists(preferred)) {
      return preferred;
    }

    const alternate = mode === "night" ? TEXTURE.skyDay : TEXTURE.skyNight;
    return this.textures.exists(alternate) ? alternate : null;
  }

  private createBackground(): void {
    const texture = this.skyTextureFor(this.themeMode);

    if (texture) {
      // Exactly one sky image for the scene's lifetime; switching modes only
      // ever re-points this object at the other texture.
      this.sky = this.add.image(0, 0, texture).setDepth(DEPTH.sky);
    } else {
      // Never render a broken image: paint a warm gradient instead.
      this.fallback = this.add.graphics().setDepth(DEPTH.sky);
    }
  }

  /**
   * Swaps the sky and re-fits it. The camera, the player, the terrain and every
   * bit of progress are untouched, and no new game object is created.
   */
  private applyThemeMode(mode: BirthdayThemeMode): void {
    if (this.themeMode === mode && this.sky) {
      return;
    }
    this.themeMode = mode;

    const texture = this.skyTextureFor(mode);
    if (!this.sky || !texture) {
      return;
    }

    this.sky.setTexture(texture);
    // The two skies have different pixel sizes, so the cover fit has to be
    // recomputed — but only the sky: the camera, the player and every bit of
    // progress stay exactly where they were.
    this.fitSky();
  }

  /**
   * Copies the repeatable slab out of the loaded island into its own canvas
   * texture, so TileSprite repeats a plain rectangle.
   */
  private createGroundTileTexture(): boolean {
    if (this.textures.exists(TEXTURE.groundTile)) {
      return true;
    }
    if (!this.textures.exists(TEXTURE.ground)) {
      return false;
    }

    const source = this.textures.get(TEXTURE.ground).getSourceImage();
    if (
      !(source instanceof HTMLImageElement) &&
      !(source instanceof HTMLCanvasElement)
    ) {
      return false;
    }

    const tile = this.textures.createCanvas(
      TEXTURE.groundTile,
      GROUND_SLAB.width,
      GROUND_SLAB.height,
    );
    if (!tile) {
      return false;
    }

    tile.context.drawImage(
      source,
      GROUND_SLAB.x,
      GROUND_SLAB.y,
      GROUND_SLAB.width,
      GROUND_SLAB.height,
      0,
      0,
      GROUND_SLAB.width,
      GROUND_SLAB.height,
    );
    tile.refresh();

    return true;
  }

  private createTerrain(): void {
    const hasTile = this.createGroundTileTexture();
    const fillColor = toColor(GROUND_FILL_COLOR);
    const grassFallback = toColor(birthdayTheme.groundFallbackGrass);
    const groundGroup = this.physics.add.staticGroup();

    for (const segment of GROUND_SEGMENTS) {
      const bandTop = segment.surfaceY - GROUND_GRASS_OFFSET;

      if (hasTile) {
        const band = this.add
          .tileSprite(
            segment.x,
            bandTop,
            segment.width,
            GROUND_BAND_HEIGHT,
            TEXTURE.groundTile,
          )
          .setOrigin(0, 0)
          .setDepth(DEPTH.ground);
        band.setTileScale(GROUND_TILE_SCALE, GROUND_TILE_SCALE);
        // Anchor the pattern to world x so neighbouring segments at the same
        // height line up instead of each restarting the tile.
        band.tilePositionX = segment.x / GROUND_TILE_SCALE;
      } else {
        this.add
          .rectangle(
            segment.x,
            bandTop,
            segment.width,
            GROUND_BAND_HEIGHT,
            grassFallback,
          )
          .setOrigin(0, 0)
          .setDepth(DEPTH.ground);
      }

      // Flat dirt below the art, so zooming out can never reveal sky under
      // solid ground. Per-segment, so holes stay open.
      this.add
        .rectangle(
          segment.x,
          bandTop + GROUND_BAND_HEIGHT,
          segment.width,
          GROUND_FILL_DEPTH,
          fillColor,
        )
        .setOrigin(0, 0)
        .setDepth(DEPTH.groundFill);

      const collider = this.add
        .rectangle(
          segment.x + segment.width / 2,
          segment.surfaceY + GROUND_COLLIDER_DEPTH / 2,
          segment.width,
          GROUND_COLLIDER_DEPTH,
        )
        .setVisible(false);
      groundGroup.add(collider);
    }

    // One collider for the whole group, registered exactly once.
    this.physics.add.collider(this.playerBody, groundGroup);
  }

  /**
   * The physics box is an invisible rectangle, kept separate from the artwork.
   * That is what lets the visual swap between the standby image and the walk
   * sheet — different frame sizes, origins and squash effects — without ever
   * disturbing collision.
   */
  private createPlayerBody(): void {
    this.playerBody = this.add
      .rectangle(0, 0, PLAYER_BODY.width, PLAYER_BODY.height)
      .setVisible(false) as DynamicRectangle;
    this.physics.add.existing(this.playerBody);
    this.playerBody.body.setCollideWorldBounds(true);
  }

  private createPlayerSprite(): void {
    this.playerSprite = this.add
      .sprite(0, 0, TEXTURE.playerStandby)
      .setDepth(DEPTH.player);
    this.applyVisualState("idle");
  }

  private createAnimations(): void {
    // A missing sheet leaves the animation uncreated; the walking state then
    // falls back to the standby pose rather than showing a broken frame.
    this.hasWalkAnimation = this.textures.exists(TEXTURE.playerWalk);
    if (this.hasWalkAnimation && !this.anims.exists(ANIM.playerWalk)) {
      this.anims.create({
        key: ANIM.playerWalk,
        frames: this.anims.generateFrameNumbers(TEXTURE.playerWalk, {
          frames: [...PLAYER_WALK.sequence],
        }),
        frameRate: PLAYER_WALK.fps,
        repeat: -1,
      });
    }

    if (this.textures.exists(TEXTURE.flag) && !this.anims.exists(ANIM.flag)) {
      this.anims.create({
        key: ANIM.flag,
        frames: this.anims.generateFrameNumbers(TEXTURE.flag, {
          start: 0,
          end: FLAG.frameCount - 1,
        }),
        frameRate: FLAG.fps,
        repeat: -1,
      });
    }
  }

  /**
   * Stand-in with the same frame geometry as the standby artwork, so every
   * scale and origin calculation keeps working if that image fails to load.
   */
  private ensurePlayerTexture(): void {
    if (this.textures.exists(TEXTURE.playerStandby)) {
      return;
    }

    const graphics = this.make.graphics({}, false);
    graphics.fillStyle(toColor(birthdayTheme.warmOrange), 1);
    graphics.fillRoundedRect(
      PLAYER_STANDBY.contentX,
      PLAYER_STANDBY.contentTop,
      PLAYER_STANDBY.contentWidth,
      PLAYER_STANDBY.contentHeight,
      90,
    );
    graphics.generateTexture(
      TEXTURE.playerStandby,
      PLAYER_STANDBY.frameWidth,
      PLAYER_STANDBY.frameHeight,
    );
    graphics.destroy();
  }

  private ensureHeartTexture(): void {
    if (this.textures.exists(TEXTURE.heart)) {
      return;
    }

    const size = 28;
    const graphics = this.make.graphics({}, false);
    graphics.fillStyle(toColor(birthdayTheme.softPink), 1);
    graphics.fillCircle(size * 0.29, size * 0.32, size * 0.29);
    graphics.fillCircle(size * 0.71, size * 0.32, size * 0.29);
    graphics.fillTriangle(
      size * 0.01,
      size * 0.4,
      size * 0.99,
      size * 0.4,
      size * 0.5,
      size * 0.98,
    );
    graphics.generateTexture(TEXTURE.heart, size, size);
    graphics.destroy();
  }

  /**
   * Stand-in bat at the same 512x512 frame size as `bat-fly.gif`, so every
   * scale and hitbox calculation keeps working if that GIF fails to load.
   */
  private ensureBatTexture(): void {
    if (this.textures.exists(TEXTURE.bat)) {
      return;
    }

    const size = 512;
    const graphics = this.make.graphics({}, false);
    graphics.fillStyle(toColor(birthdayTheme.warmBrown), 1);
    // A body with two swept wings — unmistakably an obstacle at play size.
    graphics.fillEllipse(size / 2, size / 2, size * 0.3, size * 0.42);
    graphics.fillTriangle(
      size * 0.36,
      size * 0.46,
      size * 0.02,
      size * 0.28,
      size * 0.08,
      size * 0.66,
    );
    graphics.fillTriangle(
      size * 0.64,
      size * 0.46,
      size * 0.98,
      size * 0.28,
      size * 0.92,
      size * 0.66,
    );
    graphics.generateTexture(TEXTURE.bat, size, size);
    graphics.destroy();
  }

  /** A small plain disc used for the timing-ring success burst. */
  private ensureSparkTexture(): void {
    if (this.textures.exists(TEXTURE.spark)) {
      return;
    }

    const size = 20;
    const graphics = this.make.graphics({}, false);
    graphics.fillStyle(toColor(birthdayTheme.warmOrange), 1);
    graphics.fillCircle(size / 2, size / 2, size / 2);
    graphics.generateTexture(TEXTURE.spark, size, size);
    graphics.destroy();
  }

  private createCheckpoints(): void {
    const flagScale = FLAG.displayHeight / FLAG.frameHeight;

    const hasFlag = this.textures.exists(TEXTURE.flag);

    CHECKPOINT_XS.forEach((x, index) => {
      if (hasFlag) {
        const flag = this.add
          .sprite(x, GROUND_SURFACE_Y, TEXTURE.flag)
          .setOrigin(FLAG.originX, 1)
          .setScale(flagScale)
          .setDepth(DEPTH.flag);
        flag.play(ANIM.flag);
      }

      // A few hearts bobbing beside the flag.
      for (let i = 0; i < 3; i += 1) {
        const heart = this.add
          .image(
            x - 46 + i * 34,
            GROUND_SURFACE_Y - 108 - (i % 2) * 26,
            TEXTURE.heart,
          )
          .setDepth(DEPTH.decor)
          .setScale(0.65)
          .setAlpha(0.85);
        this.tweens.add({
          targets: heart,
          y: heart.y - 15,
          duration: 1400 + i * 260,
          yoyo: true,
          repeat: -1,
          ease: "Sine.InOut",
        });
      }

      const zone = this.createTriggerZone(x, GROUND_SURFACE_Y);
      this.checkpointZones.push(zone);
      this.physics.add.overlap(this.playerBody, zone, () =>
        this.handleCheckpoint(index),
      );
    });
  }

  private createFinish(): void {
    this.drawFinishArch();

    this.finishZone = this.createTriggerZone(FINISH_X, GROUND_SURFACE_Y);
    this.physics.add.overlap(this.playerBody, this.finishZone, () =>
      this.handleFinish(),
    );
  }

  /** Pink-and-orange arch with a checkered banner and a few hearts. */
  private drawFinishArch(): void {
    const postWidth = 15;
    const postHeight = 210;
    const halfSpan = 62;
    const bannerHeight = 48;
    const top = GROUND_SURFACE_Y - postHeight;

    const graphics = this.add.graphics().setDepth(DEPTH.finish);

    graphics.fillStyle(toColor(birthdayTheme.warmOrange), 1);
    graphics.fillRoundedRect(
      FINISH_X - halfSpan - postWidth,
      top,
      postWidth,
      postHeight,
      4,
    );
    graphics.fillRoundedRect(FINISH_X + halfSpan, top, postWidth, postHeight, 4);

    const bannerLeft = FINISH_X - halfSpan - postWidth;
    const bannerWidth = halfSpan * 2 + postWidth * 2;
    const rose = toColor(birthdayTheme.deepRose);
    const orange = toColor(birthdayTheme.deepOrange);
    graphics.fillGradientStyle(rose, orange, rose, orange, 1);
    graphics.fillRoundedRect(bannerLeft, top, bannerWidth, bannerHeight, 8);

    // Checker band: reads unmistakably as a finish line, no borrowed artwork.
    const cell = bannerHeight / 3;
    graphics.fillStyle(toColor(birthdayTheme.cream), 0.9);
    for (let column = 0; column * cell < bannerWidth; column += 1) {
      for (let row = 0; row < 3; row += 1) {
        if ((column + row) % 2 !== 0) {
          continue;
        }
        const cellX = bannerLeft + column * cell;
        const width = Math.min(cell, bannerLeft + bannerWidth - cellX);
        graphics.fillRect(cellX, top + row * cell, width, cell);
      }
    }

    for (let i = 0; i < 3; i += 1) {
      const heart = this.add
        .image(FINISH_X - 40 + i * 40, top - 30 - (i % 2) * 18, TEXTURE.heart)
        .setDepth(DEPTH.decor)
        .setScale(0.8);
      this.tweens.add({
        targets: heart,
        y: heart.y - 14,
        duration: 1600 + i * 220,
        yoyo: true,
        repeat: -1,
        ease: "Sine.InOut",
      });
    }
  }

  private createTriggerZone(x: number, surfaceY: number): StaticRectangle {
    const zone = this.add
      .rectangle(
        x,
        surfaceY - TRIGGER_ZONE.height / 2,
        TRIGGER_ZONE.width,
        TRIGGER_ZONE.height,
      )
      .setVisible(false) as StaticRectangle;
    this.physics.add.existing(zone, true);
    return zone;
  }

  // ------------------------------------------------------------- enemies

  /**
   * One overlap covers every bat, present or future — the same "one collider
   * for the whole group" shape `createTerrain` uses for ground segments — so a
   * newly spawned bat is live the instant it joins `batGroup`, with nothing to
   * re-register.
   *
   * The wall group is created empty and reused for the whole scene lifetime;
   * the encounter only ever adds and removes its blocks, so no Phaser object is
   * ever duplicated across retries.
   */
  private createEnemies(): void {
    // `allowGravity: false` has to be a *group default*: `Group.add` re-applies
    // every default to the child's body, so a per-sprite setting made before
    // the add would be overwritten right back to gravity-on, zero-velocity —
    // which is precisely what made the bats drop vertically.
    this.batGroup = this.physics.add.group({ allowGravity: false });

    this.physics.add.overlap(this.playerBody, this.batGroup, () =>
      this.handleBatCollision(),
    );

    this.wallGroup = this.physics.add.staticGroup();
    this.physics.add.collider(this.batGroup, this.wallGroup, () =>
      this.handleWallImpact(),
    );

    // Drawn in world space, above the cat: a screen-space overlay would also be
    // scaled by the camera zoom, so its radii would no longer match the
    // tolerance they are compared against.
    this.ringGraphics = this.add.graphics().setDepth(DEPTH.ui);

    this.syncFinishZone();
  }

  /** One of the two route lanes, at route size. */
  private spawnRegularBat(lane: RegularBatLane): BatEnemy {
    return this.spawnBat(
      lane,
      REGULAR_BAT_LANES[lane],
      BAT_SIZE.regular,
      BAT_MIN_APPROACH_DISTANCE,
    );
  }

  /** One of the final trio's three widely-spaced lanes, at set-piece size. */
  private spawnFinalBat(lane: BatLane): BatEnemy {
    return this.spawnBat(
      lane,
      FINAL_BAT_LANES[lane],
      BAT_SIZE.final,
      FINAL_BAT_MIN_APPROACH_DISTANCE,
    );
  }

  /**
   * Places a bat off-screen to the right, in its lane, moving straight left.
   *
   * Gravity off, `velocityY` pinned to 0 and no per-frame y writes anywhere:
   * the lane's y is set once, here, and the body only ever integrates its
   * negative x velocity from then on.
   */
  private spawnBat(
    lane: BatLane,
    geometry: BatLaneGeometry,
    size: { readonly contentWidth: number; readonly hitboxWidth: number },
    minApproachDistance: number,
  ): BatEnemy {
    const camera = this.cameras.main;
    const offscreen = camera.width / camera.zoom / 2 + BAT_OFFSCREEN_MARGIN;
    // Off-screen on a wide viewport, and far enough away to be reactable on a
    // narrow one — whichever of the two is greater.
    const x = this.playerBody.x + Math.max(offscreen, minApproachDistance);

    // The frame's padding is lopsided, so the sprite's centre is placed by
    // working back from where the *artwork's* centre needs to be. Every lane is
    // measured up from the live ground surface, never from a screen coordinate.
    const scale = batScaleFor(size.contentWidth);
    const spriteCenterOffset =
      geometry.contentCenterOffset - BAT_CONTENT_CENTER_RISE * scale;
    const y = GROUND_SURFACE_Y - spriteCenterOffset;

    const sprite = this.physics.add.sprite(x, y, TEXTURE.bat).setDepth(DEPTH.bat);
    // One uniform scale for both axes: the artwork can never be stretched.
    sprite.setScale(scale);

    // Added to the group *before* the body is configured: `Group.add` applies
    // the group defaults, so anything set beforehand would be discarded.
    this.batGroup.add(sprite);

    const body = sprite.body as Phaser.Physics.Arcade.Body;
    body.setAllowGravity(false);

    // `Body.setSize` takes source-texture pixels and then scales them by the
    // sprite's scale, so the display-space box wanted here is divided back out.
    const sourceWidth = size.hitboxWidth / sprite.scaleX;
    const sourceHeight = geometry.hitboxHeight / sprite.scaleY;
    body.setSize(sourceWidth, sourceHeight, false);

    // Phaser positions a body at
    //   spriteY + scaleY * (offsetY - displayOriginY)
    // so centring the box on the sprite and then pushing it down by the gap
    // between the sprite's centre and the lane's hitbox centre lands it
    // exactly on the lane — which is how a low bat keeps a ground-level box
    // under artwork that still clears the grass.
    const hitboxDrop = spriteCenterOffset - geometry.hitboxCenterOffset;
    body.setOffset(
      sprite.displayOriginX - sourceWidth / 2,
      sprite.displayOriginY - sourceHeight / 2 + hitboxDrop / sprite.scaleY,
    );

    body.setVelocity(-birthdayConfig.gameplay.batSpeed, 0);

    // Wing-wobble is a *rotation* tween: tweening x or y would fight Arcade's
    // own position integration and drag the bat off its lane.
    this.tweens.add({
      targets: sprite,
      angle: { from: -7, to: 7 },
      duration: 420 + Math.random() * 160,
      yoyo: true,
      repeat: -1,
      ease: "Sine.InOut",
    });

    const bat: BatEnemy = { sprite, lane };
    this.bats.push(bat);
    return bat;
  }

  /**
   * Arms regular encounters as the player reaches them, runs the final
   * encounter's own state machine, and retires bats that have gone by.
   */
  private updateBats(time: number): void {
    // Regular spawning is paused for the whole final encounter.
    if (this.finalState === "inactive" || this.finalState === "completed") {
      BAT_ENCOUNTERS.forEach((encounter, index) => {
        if (
          this.firedEncounters.has(index) ||
          this.playerBody.x < encounter.triggerX
        ) {
          return;
        }
        this.firedEncounters.add(index);
        this.spawnRegularBat(encounter.lane);
      });
    }

    // Off the left of the level, or well behind the player: either way it can
    // no longer matter, so it is destroyed rather than flown forever.
    for (const bat of this.bats) {
      if (
        bat.sprite.x < -bat.sprite.displayWidth ||
        bat.sprite.x < this.playerBody.x - BAT_DESPAWN_MARGIN
      ) {
        bat.sprite.destroy();
      }
    }
    this.bats = this.bats.filter((bat) => bat.sprite.active);
    this.finalBats = this.finalBats.filter((bat) => bat.sprite.active);

    this.updateFinalEncounter(time);
  }

  /** Destroys every live bat and re-arms every encounter. */
  private clearAllBats(): void {
    for (const bat of this.bats) {
      bat.sprite.destroy();
    }
    this.bats = [];
    this.finalBats = [];
    this.firedEncounters.clear();
  }

  private handleBatCollision(): void {
    if (this.isDead) {
      return;
    }

    this.isDead = true;
    this.applyGameplayActive(false);
    this.applyVisualState("dead");
    // The prompt must not survive the death it caused.
    this.hideRing();
    this.bridge.emit({ kind: "death" });
  }

  // --------------------------------------------------------- final encounter

  /** Drives the encounter's state machine; called once per gameplay frame. */
  private updateFinalEncounter(time: number): void {
    switch (this.finalState) {
      case "inactive":
        if (this.playerBody.x >= FINAL_ENCOUNTER_TRIGGER_X) {
          this.startFinalEncounter();
        }
        return;

      case "approaching":
        // The trio flew past without being stopped and without touching the
        // cat: reset so the encounter can arm again, rather than locking the
        // finish line behind an event that can no longer happen.
        if (this.finalBats.length === 0) {
          this.resetFinalEncounter();
          return;
        }
        // Close enough to be plainly on screen: they stop here and the timing
        // challenge takes over.
        if (this.leadingBatDistance() <= this.batStandoffDistance()) {
          this.beginFirstAttempt();
        }
        return;

      case "first-attempt":
      case "second-attempt":
        this.updateRing(time);
        return;

      case "wall-rising":
        // Safety net: if the bats somehow expire without reaching the wall,
        // finish the sequence rather than stalling here.
        if (this.finalBats.length === 0) {
          this.handleWallImpact();
        }
        return;

      case "failed":
        // Both goes are spent and the bats are on their way in. If they somehow
        // expire without landing a hit, re-arm rather than deadlock the finish.
        if (this.finalBats.length === 0) {
          this.resetFinalEncounter();
        }
        return;

      case "impact":
      case "completed":
        return;
    }
  }

  /** How far the nearest ambush bat still is from the cat. */
  private leadingBatDistance(): number {
    return this.finalBats.reduce(
      (min, bat) => Math.min(min, bat.sprite.x - this.playerBody.x),
      Number.POSITIVE_INFINITY,
    );
  }

  /**
   * Where the trio holds position: inside the view so they are visibly waiting,
   * but clamped so there is always room for the wall and a visible crash.
   */
  private batStandoffDistance(): number {
    const camera = this.cameras.main;
    const halfView = camera.width / camera.zoom / 2;
    return Phaser.Math.Clamp(
      halfView - FINAL_BAT_STANDOFF.viewMargin,
      FINAL_BAT_STANDOFF.min,
      FINAL_BAT_STANDOFF.max,
    );
  }

  /**
   * Spawns the trio, which then flies in under its own velocity.
   *
   * Every live regular bat is cleared first, so the only enemies on screen for
   * the encounter are its own three — which also means the wall's collider can
   * treat any bat that reaches it as part of the ambush.
   */
  private startFinalEncounter(): void {
    for (const bat of this.bats) {
      bat.sprite.destroy();
    }
    this.bats = [];

    this.finalState = "approaching";
    this.attempt = 1;
    this.fHeld = false;
    this.wallImpactHandled = false;

    // All three share one spawn call, so they leave at the same x with the
    // same speed and stay in formation the whole way in.
    this.finalBats = FINAL_ENCOUNTER_LANES.map((lane) => this.spawnFinalBat(lane));
  }

  /** Bats hold, cat is locked, first ring is armed. */
  private beginFirstAttempt(): void {
    this.attempt = 1;
    this.finalState = "first-attempt";
    this.setFinalBatsHolding(true);
    // The lead-in is baked into the start time rather than scheduled, so there
    // is no timer that could fire twice or outlive the encounter.
    this.ringStartedAt = this.time.now + birthdayConfig.boss.ringDelayMs;
    this.bridge.emit({ kind: "boss-ring", active: true, attempt: 1 });
  }

  /**
   * Freezes or releases the trio in place.
   *
   * Holding them is what makes a two-attempt challenge possible at all: the two
   * rings can run for over four seconds, which no approach distance could
   * absorb. Their wing-wobble tween keeps running, so they still read as alive.
   */
  private setFinalBatsHolding(holding: boolean): void {
    const speed = holding ? 0 : birthdayConfig.gameplay.batSpeed;
    for (const bat of this.finalBats) {
      const body = bat.sprite.body as Phaser.Physics.Arcade.Body | null;
      body?.setVelocityX(-speed);
    }
  }

  /**
   * Reads F (key or touch) and resolves the current attempt.
   *
   * Presses land only inside the live window: during a lead-in the edge is still
   * consumed, so mashing F early cannot bank a hit and a key held over from the
   * previous attempt has to be released first.
   */
  private updateRing(time: number): void {
    const { ring } = birthdayConfig.boss;
    const spec = ring.attempts[this.attempt - 1];

    const input = this.bridge.virtualInput;
    const action = input.action || this.keys?.f.isDown || false;
    // Rising edge only, so holding F can never resolve the same ring twice.
    const justPressed = action && !this.fHeld;
    this.fHeld = action;

    if (!spec) {
      return;
    }

    // Lead-in: only the target ring is drawn, and presses are ignored.
    if (time < this.ringStartedAt) {
      this.drawRing(ring.startRadius, ring.targetRadius);
      return;
    }

    const t = Phaser.Math.Clamp(
      (time - this.ringStartedAt) / spec.durationMs,
      0,
      1,
    );
    const currentRadius = Phaser.Math.Linear(ring.startRadius, ring.endRadius, t);

    this.drawRing(currentRadius, ring.targetRadius);

    if (justPressed) {
      // Tolerance is a fraction of the whole sweep, so the two attempts stay
      // directly comparable however their durations are tuned.
      const tolerancePx = spec.tolerance * (ring.startRadius - ring.endRadius);
      if (Math.abs(currentRadius - ring.targetRadius) <= tolerancePx) {
        this.raiseWall();
      } else {
        this.failAttempt();
      }
      return;
    }

    if (t >= 1) {
      this.failAttempt();
    }
  }

  /**
   * A missed window. The first miss buys a slower, wider second go rather than
   * ending the run; the second gives the bats the cat.
   */
  private failAttempt(): void {
    if (this.attempt === 1) {
      this.attempt = 2;
      this.finalState = "second-attempt";
      // A longer beat than the first lead-in — this is what "Last Chance!" is
      // read during. `fHeld` is deliberately left alone, so a key still held
      // from the missed press has to be released before it counts again.
      this.ringStartedAt = this.time.now + birthdayConfig.boss.lastChancePauseMs;
      this.bridge.emit({ kind: "boss-ring", active: true, attempt: 2 });
      return;
    }

    this.finalState = "failed";
    this.hideRing();
    // Released at full speed: from here the encounter resolves the same way any
    // other bat does, through the shared collision path.
    this.setFinalBatsHolding(false);
  }

  /** Both rings, centred over the cat: the fixed target and the shrinking one. */
  private drawRing(currentRadius: number, targetRadius: number): void {
    const graphics = this.ringGraphics;
    if (!graphics) {
      return;
    }

    const x = this.playerBody.x;
    const y = GROUND_SURFACE_Y - RING_HEIGHT_ABOVE_GROUND;

    graphics.clear();
    graphics.lineStyle(4, toColor(birthdayTheme.deepRose), 1);
    graphics.strokeCircle(x, y, targetRadius);
    graphics.lineStyle(6, toColor(birthdayTheme.warmOrange), 1);
    graphics.strokeCircle(x, y, currentRadius);
  }

  private hideRing(): void {
    this.fHeld = false;
    this.ringGraphics?.clear();
    this.bridge.emit({
      kind: "boss-ring",
      active: false,
      attempt: this.attempt,
    });
  }

  /**
   * Where the wall goes up: a short, fixed distance in front of the cat's
   * *current world position*, so it is always between the cat and the bats no
   * matter where along the corridor the press happens, how far the camera has
   * scrolled, or how long the route is.
   *
   * The clamp only ever pulls the wall **closer** to the cat, never further
   * away. Bats travel leftward, so a wall placed beyond them would be behind
   * them and useless — the earlier version's `max(...)` against the bats' x did
   * exactly that, which is why the wall was appearing off toward the finish.
   */
  private wallXForPlayer(): number {
    const playerX = this.playerBody.x;
    const preferred = playerX + FINAL_WALL.offsetFromPlayer;

    const leadingBatX = this.finalBats.reduce(
      (min, bat) => Math.min(min, bat.sprite.x),
      Number.POSITIVE_INFINITY,
    );
    if (!Number.isFinite(leadingBatX)) {
      return preferred;
    }

    // Stay in front of the nearest bat where possible, but never end up inside
    // the cat: normally the bats are hundreds of px away and `preferred` wins.
    return Math.max(
      playerX + FINAL_WALL.minOffsetFromPlayer,
      Math.min(preferred, leadingBatX - FINAL_WALL.clearanceFromBats),
    );
  }

  /**
   * The press landed: raises the wall directly in front of the cat, spanning all
   * three bat lanes.
   *
   * Three stacked colliders give it a solid face at every level, but the artwork
   * is a **single** tile sprite covering the whole column. Three separate sprites
   * each restarted the texture at their own top edge, which put a grass line
   * across every joint and made the wall read as three floating blocks; one
   * sprite has no joints to show.
   *
   * The bats are *not* destroyed here — they resume and fly into the wall, and
   * `handleWallImpact` takes over when they arrive.
   */
  private raiseWall(): void {
    this.finalState = "wall-rising";
    this.hideRing();

    const wallX = this.wallXForPlayer();
    const wallHeight = FINAL_WALL.blockHeight * FINAL_WALL.blockCount;
    // Sunk below the ground line so the base merges into the existing grass
    // rather than sitting on it as a hard edge.
    const visualHeight = wallHeight + FINAL_WALL.baseOverlap;
    const baseY = GROUND_SURFACE_Y + FINAL_WALL.baseOverlap;
    const restingY = baseY;
    const buriedY = baseY + visualHeight;

    if (this.textures.exists(TEXTURE.groundTile)) {
      const column = this.add
        .tileSprite(
          wallX,
          buriedY,
          FINAL_WALL.blockWidth,
          visualHeight,
          TEXTURE.groundTile,
        )
        // Anchored at its base, so it hangs below the ground and slides up.
        .setOrigin(0.5, 1)
        .setDepth(DEPTH.wall);
      // Scaled so a single vertical repeat spans the entire column: the slab's
      // grass row lands once, at the very top, and everything below it is
      // unbroken soil. Any smaller scale would wrap and band the wall with
      // grass lines partway up.
      const tileScale = visualHeight / GROUND_SLAB.height;
      column.setTileScale(tileScale, tileScale);
      // Anchored to world x, the same way `createTerrain` aligns its bands, so
      // the column does not look like a copy of the ground beside it.
      column.tilePositionX = wallX / tileScale;
      this.wallVisual = column;
    } else {
      this.wallVisual = this.add
        .rectangle(
          wallX,
          buriedY,
          FINAL_WALL.blockWidth,
          visualHeight,
          toColor(GROUND_FILL_COLOR),
        )
        .setOrigin(0.5, 1)
        .setDepth(DEPTH.wall);
    }

    // Rises out of the ground as one piece. `DEPTH.wall` sits *below* the whole
    // terrain, so the part still underground is hidden behind it instead of
    // sliding visibly over the grass.
    this.wallRiseTween?.remove();
    this.wallRiseTween = this.tweens.add({
      targets: this.wallVisual,
      y: restingY,
      duration: FINAL_WALL.riseMs,
      ease: "Back.easeOut",
    });

    // Colliders go in at their final height immediately: the bats are still a
    // few hundred px out, so the wall is solid long before any of them arrives,
    // and the rise is never something they can slip through.
    for (let level = 0; level < FINAL_WALL.blockCount; level += 1) {
      const blockBottom = GROUND_SURFACE_Y - level * FINAL_WALL.blockHeight;
      const collider = this.add
        .rectangle(
          wallX,
          blockBottom - FINAL_WALL.blockHeight / 2,
          FINAL_WALL.blockWidth,
          FINAL_WALL.blockHeight,
        )
        .setVisible(false);
      this.wallGroup.add(collider);
    }

    // The wall is solid for the cat too, which is what stops the player simply
    // walking through the encounter to the finish line.
    this.wallPlayerCollider?.destroy();
    this.wallPlayerCollider = this.physics.add.collider(
      this.playerBody,
      this.wallGroup,
    );

    // Released so they fly into it, rather than being destroyed where they hover.
    this.setFinalBatsHolding(false);
  }

  /**
   * The trio has reached the wall. Fires once however many of the three land on
   * the same frame — which is what keeps `boom.mp3` to a single play.
   */
  private handleWallImpact(): void {
    if (this.finalState !== "wall-rising" || this.wallImpactHandled) {
      return;
    }
    this.wallImpactHandled = true;
    this.finalState = "impact";

    for (const bat of this.finalBats) {
      this.burstImpact(bat.sprite.x, bat.sprite.y);
      bat.sprite.destroy();
    }
    this.bats = this.bats.filter((bat) => bat.sprite.active);
    this.finalBats = [];

    this.cameras.main.shake(220, 0.006);
    // React owns every one-shot: this is what plays boom.mp3, exactly once.
    this.bridge.emit({ kind: "boss-success" });

    this.time.delayedCall(FINAL_WALL.removeAfterMs, () => {
      if (this.finalState !== "impact") {
        return;
      }
      this.clearWall();
      this.finalState = "completed";
      // Normal speed is back (nothing slows a "completed" encounter) and the
      // finish trigger opens for the first time this run.
      this.syncFinishZone();
    });
  }

  /** Removes the wall's colliders and artwork without touching the group. */
  private clearWall(): void {
    this.wallRiseTween?.remove();
    this.wallRiseTween = undefined;
    this.wallPlayerCollider?.destroy();
    this.wallPlayerCollider = undefined;
    this.wallGroup.clear(true, true);
    this.wallVisual?.destroy();
    this.wallVisual = undefined;
  }

  /**
   * Back to `inactive`, ready to arm again, with nothing left behind: no wall,
   * no ring, and the attempt counter wound back to the first go.
   */
  private resetFinalEncounter(): void {
    this.clearWall();
    this.wallImpactHandled = false;
    this.finalState = "inactive";
    this.hideRing();
    this.attempt = 1;
    this.ringStartedAt = 0;
    this.syncFinishZone();
  }

  /** The finish line exists only once the encounter has been completed. */
  private syncFinishZone(): void {
    if (this.finishZone) {
      this.finishZone.body.enable =
        this.finalState === "completed" && !this.finishTriggered;
    }
  }

  /** A short particle burst for the wall crash — a "boom", not more hearts. */
  private burstImpact(x: number, y: number): void {
    const emitter = this.add.particles(x, y, TEXTURE.spark, {
      speed: { min: 90, max: 240 },
      angle: { min: 0, max: 360 },
      gravityY: 0,
      lifespan: 500,
      scale: { start: 1.1, end: 0 },
      alpha: { start: 1, end: 0 },
      emitting: false,
    });
    emitter.setDepth(DEPTH.particles);
    emitter.explode(18);
    this.time.delayedCall(700, () => emitter.destroy());
  }

  private registerKeys(): void {
    const keyboard = this.input.keyboard;
    if (!keyboard) {
      return;
    }

    this.keys = keyboard.addKeys({
      left: Phaser.Input.Keyboard.KeyCodes.LEFT,
      right: Phaser.Input.Keyboard.KeyCodes.RIGHT,
      up: Phaser.Input.Keyboard.KeyCodes.UP,
      a: Phaser.Input.Keyboard.KeyCodes.A,
      d: Phaser.Input.Keyboard.KeyCodes.D,
      w: Phaser.Input.Keyboard.KeyCodes.W,
      space: Phaser.Input.Keyboard.KeyCodes.SPACE,
      down: Phaser.Input.Keyboard.KeyCodes.DOWN,
      s: Phaser.Input.Keyboard.KeyCodes.S,
      f: Phaser.Input.Keyboard.KeyCodes.F,
    }) as PlayerKeys;
  }

  // ------------------------------------------------------------------ layout

  /** Re-fits the camera and background to the canvas. Creates nothing. */
  private layout(): void {
    const camera = this.cameras.main;
    const { width, height } = this.scale.gameSize;

    // Zoom so a constant slice of world is visible: identical jump distances
    // on every screen, and no letterboxing.
    const zoom = Phaser.Math.Clamp(
      Math.min(height / DESIGN_VIEW_HEIGHT, width / MIN_VIEW_WIDTH),
      CAMERA.minZoom,
      CAMERA.maxZoom,
    );
    camera.setZoom(zoom);

    this.fitSky();
    this.updateCamera(true);
    this.drawFallback();
  }

  /**
   * Cover-fits whichever sky is active. Split out of `layout` so switching modes
   * can re-fit the new texture — the two skies are different pixel sizes —
   * without also snapping the camera.
   */
  private fitSky(): void {
    if (!this.sky) {
      return;
    }

    const camera = this.cameras.main;
    const viewWidth = camera.width / camera.zoom;
    const viewHeight = camera.height / camera.zoom;

    this.sky.setScale(
      Math.max(viewWidth / this.sky.width, viewHeight / this.sky.height),
    );
  }

  private updateCamera(immediate: boolean): void {
    const camera = this.cameras.main;
    const viewWidth = camera.width / camera.zoom;
    const viewHeight = camera.height / camera.zoom;
    const halfWidth = viewWidth / 2;

    const target = Phaser.Math.Clamp(
      this.playerBody.x,
      halfWidth,
      Math.max(LEVEL_WIDTH - halfWidth, halfWidth),
    );

    this.cameraCenterX = immediate
      ? target
      : Phaser.Math.Linear(this.cameraCenterX, target, CAMERA.lerp);
    this.cameraCenterY = GROUND_SURFACE_Y - viewHeight * CAMERA.verticalBias;

    camera.centerOn(this.cameraCenterX, this.cameraCenterY);

    // The sky is pinned to the view, so it can never expose an edge.
    this.sky?.setPosition(this.cameraCenterX, this.cameraCenterY);
  }

  private drawFallback(): void {
    const graphics = this.fallback;
    if (!graphics) {
      return;
    }

    const camera = this.cameras.main;
    const viewWidth = camera.width / camera.zoom;
    const viewHeight = camera.height / camera.zoom;
    const top = toColor(birthdayTheme.skyFallbackTop);
    const bottom = toColor(birthdayTheme.skyFallbackBottom);

    graphics.clear();
    graphics.fillGradientStyle(top, top, bottom, bottom, 1);
    graphics.fillRect(
      this.cameraCenterX - viewWidth,
      this.cameraCenterY - viewHeight,
      viewWidth * 2,
      viewHeight * 2,
    );
  }

  // ------------------------------------------------------------------ update

  update(time: number): void {
    if (this.gameplayActive) {
      this.updateMovement(time);
      this.updateVisualState();
      this.updateBats(time);
      this.checkFallOut();
    }

    this.updateCamera(false);
    this.syncSprite();

    if (this.fallback) {
      this.drawFallback();
    }
  }

  private updateMovement(time: number): void {
    const body = this.playerBody.body;
    const input = this.bridge.virtualInput;
    const keys = this.keys;

    const left = input.left || keys?.left.isDown || keys?.a.isDown || false;
    const right = input.right || keys?.right.isDown || keys?.d.isDown || false;
    const jump =
      input.jump ||
      keys?.up.isDown ||
      keys?.w.isDown ||
      keys?.space.isDown ||
      false;
    const duck = input.duck || keys?.down.isDown || keys?.s.isDown || false;

    this.updateDuckState(duck);

    // Opposite keys cancel instead of one silently winning.
    const direction = Number(right) - Number(left);
    body.setVelocityX(direction * this.currentMoveSpeed());
    if (direction !== 0) {
      this.facing = direction > 0 ? 1 : -1;
    }

    if (body.onFloor()) {
      this.lastGroundedAt = time;
    }

    const withinCoyote = time - this.lastGroundedAt <= COYOTE_MS;
    // `jumpHeld` makes this a rising edge, so holding the key cannot bunny-hop,
    // and consuming `lastGroundedAt` rules out a second jump in mid-air.
    if (jump && !this.jumpHeld && withinCoyote) {
      body.setVelocityY(birthdayConfig.gameplay.jumpVelocity);
      this.lastGroundedAt = Number.NEGATIVE_INFINITY;
    }
    this.jumpHeld = jump;
  }

  /**
   * Normal speed everywhere except during the final encounter.
   *
   * While a ring is up the cat is held completely still: it is a timing
   * challenge, not a movement one, and letting the cat walk during it would also
   * let it close the gap on bats that are deliberately holding position —
   * turning a fair two-attempt window into a race the player cannot see.
   */
  private currentMoveSpeed(): number {
    const { moveSpeed } = birthdayConfig.gameplay;
    switch (this.finalState) {
      case "first-attempt":
      case "second-attempt":
        return 0;
      case "inactive":
      case "completed":
        return moveSpeed;
      default:
        return moveSpeed * birthdayConfig.boss.slowMoveMultiplier;
    }
  }

  /**
   * Resizes the collision box in place rather than replacing it: shrinking
   * from the top keeps the box's bottom pinned to the same feet line, so
   * ducking never makes the cat sink into or float above the ground.
   */
  private updateDuckState(duck: boolean): void {
    if (duck === this.isDucking) {
      return;
    }
    this.isDucking = duck;

    const body = this.playerBody.body;
    if (duck) {
      body.setSize(PLAYER_DUCK_BODY.width, PLAYER_DUCK_BODY.height, false);
      body.setOffset(0, PLAYER_BODY.height - PLAYER_DUCK_BODY.height);
    } else {
      body.setSize(PLAYER_BODY.width, PLAYER_BODY.height, false);
      body.setOffset(0, 0);
    }
  }

  private updateVisualState(): void {
    const body = this.playerBody.body;
    const onFloor = body.onFloor();

    let next: PlayerVisualState;
    if (!onFloor) {
      next = body.velocity.y < 0 ? "jumping" : "falling";
    } else if (this.isDucking) {
      next = "ducking";
    } else if (Math.abs(body.velocity.x) > 5) {
      next = "walking";
    } else {
      next = "idle";
    }

    if (next !== this.visualState) {
      this.applyVisualState(next);
    }
  }

  /** Keeps the visual on top of the physics box without coupling the two. */
  private syncSprite(): void {
    const sprite = this.playerSprite;
    sprite.setPosition(
      this.playerBody.x,
      this.playerBody.y + PLAYER_BODY.height / 2,
    );
    sprite.setFlipX(this.facing < 0);

    if (this.visualState === "jumping") {
      sprite.setAngle(this.facing < 0 ? 5 : -5);
    } else if (this.visualState === "falling") {
      sprite.setAngle(this.facing < 0 ? -5 : 5);
    }
  }

  private checkFallOut(): void {
    if (this.isDead || this.playerBody.y <= DEATH_Y) {
      return;
    }

    this.isDead = true;
    this.applyGameplayActive(false);
    this.applyVisualState("dead");
    this.hideRing();
    this.bridge.emit({ kind: "death" });
  }

  // ------------------------------------------------------------------ visual

  private applyVisualState(state: PlayerVisualState): void {
    const sprite = this.playerSprite;
    this.visualState = state;

    if (state === "walking" && this.hasWalkAnimation) {
      sprite.setOrigin(0.5, 1);
      sprite.setScale(this.walkScale);
      sprite.setAngle(0);
      sprite.play(ANIM.playerWalk, true);
      return;
    }

    sprite.stop();
    sprite.setTexture(TEXTURE.playerStandby);
    sprite.setOrigin(0.5, PLAYER_STANDBY.feetRow / PLAYER_STANDBY.frameHeight);

    // No dedicated jump art exists, so the standby pose gets a gentle
    // squash/stretch instead.
    switch (state) {
      case "jumping":
        sprite.setScale(this.standbyScale * 0.93, this.standbyScale * 1.09);
        break;
      case "falling":
        sprite.setScale(this.standbyScale * 1.07, this.standbyScale * 0.93);
        break;
      case "ducking":
        // Shorter and slightly wider, shrinking up from the same feet line —
        // the same squash-stretch trick jump/fall use, kept mild so the cat
        // still reads as itself rather than a flattened smear.
        sprite.setScale(this.standbyScale * 1.08, this.standbyScale * 0.66);
        break;
      case "dead":
        sprite.setScale(this.standbyScale);
        sprite.setAngle(180);
        break;
      default:
        sprite.setScale(this.standbyScale);
        sprite.setAngle(0);
    }
  }

  // -------------------------------------------------------------- milestones

  private handleCheckpoint(index: number): void {
    if (
      !this.gameplayActive ||
      this.isDead ||
      this.completedCheckpoints.has(index) ||
      this.durableCheckpoints.has(index)
    ) {
      return;
    }

    this.completedCheckpoints.add(index);
    const zone = this.checkpointZones[index];
    if (zone) {
      this.burstHearts(zone.x, zone.y);
    }
    // Switching the body off is what makes a checkpoint fire exactly once,
    // however many overlap callbacks the same frame produces.
    this.syncCheckpointZones();

    this.applyGameplayActive(false);
    this.bridge.emit({ kind: "checkpoint", index });
  }

  private handleFinish(): void {
    if (
      !this.gameplayActive ||
      this.isDead ||
      this.finishTriggered ||
      // Belt-and-braces alongside the disabled trigger body: the finish is
      // unreachable until the final encounter has actually been completed.
      this.finalState !== "completed"
    ) {
      return;
    }

    this.finishTriggered = true;
    if (this.finishZone) {
      this.finishZone.body.enable = false;
      this.burstHearts(this.finishZone.x, this.finishZone.y);
    }

    this.applyGameplayActive(false);
    this.bridge.emit({ kind: "finish" });
  }

  private burstHearts(x: number, y: number): void {
    const emitter = this.add.particles(x, y, TEXTURE.heart, {
      speed: { min: 70, max: 190 },
      angle: { min: 225, max: 315 },
      gravityY: 240,
      lifespan: 950,
      scale: { start: 0.9, end: 0 },
      alpha: { start: 1, end: 0 },
      emitting: false,
    });
    emitter.setDepth(DEPTH.particles);
    emitter.explode(16);
    this.time.delayedCall(1300, () => emitter.destroy());
  }

  // ----------------------------------------------------------- state control

  private applyGameplayActive(active: boolean): void {
    this.gameplayActive = active;

    if (active) {
      this.physics.resume();
      this.input.keyboard?.addCapture(CAPTURED_KEYS);
      return;
    }

    this.playerBody.body.setVelocityX(0);
    this.jumpHeld = false;
    // Pausing the physics world freezes the level safely without stopping the
    // scene, so resize handling and the flag animations keep working.
    this.physics.pause();
    this.input.keyboard?.removeCapture(CAPTURED_KEYS);

    if (!this.isDead) {
      this.applyVisualState("idle");
    }
  }

  /**
   * Where a retry puts the cat: the furthest checkpoint whose outcome is
   * *durably* saved, else the level's start.
   *
   * Read from `durableCheckpoints` rather than the per-run set, because that is
   * the one that survives a death — Checkpoint 2 before Checkpoint 1, so the
   * later progress always wins.
   */
  private respawnX(): number {
    if (this.durableCheckpoints.has(CHECKPOINT_2_INDEX)) {
      return CHECKPOINT_RESPAWN_XS[CHECKPOINT_2_INDEX];
    }
    if (this.durableCheckpoints.has(CHECKPOINT_1_INDEX)) {
      return CHECKPOINT_RESPAWN_XS[CHECKPOINT_1_INDEX];
    }
    return birthdayConfig.gameplay.startX;
  }

  /**
   * Puts the cat down at `spawnX` in a wholly clean state: no leftover
   * velocity, no held jump or duck, and the full-height standing body back in
   * place regardless of the pose it died in.
   */
  private resetPlayer(spawnX: number): void {
    const startY = GROUND_SURFACE_Y - PLAYER_BODY.height / 2;
    this.playerBody.body.reset(spawnX, startY);
    this.playerBody.body.setVelocity(0, 0);
    this.isDucking = false;
    this.playerBody.body.setSize(PLAYER_BODY.width, PLAYER_BODY.height, false);
    this.playerBody.body.setOffset(0, 0);
    this.facing = 1;
    this.jumpHeld = false;
    this.fHeld = false;
    this.lastGroundedAt = Number.NEGATIVE_INFINITY;
    this.applyVisualState("idle");
    this.syncSprite();
  }

  /**
   * Marks every bat encounter at or behind `spawnX` as already used.
   *
   * Without this, respawning at a checkpoint would satisfy the trigger for
   * every encounter the cat had already walked past, and they would all spawn
   * at once on the first frame back.
   */
  private armEncountersFrom(spawnX: number): void {
    this.firedEncounters.clear();
    BAT_ENCOUNTERS.forEach((encounter, index) => {
      if (encounter.triggerX <= spawnX) {
        this.firedEncounters.add(index);
      }
    });
  }

  /**
   * Applies the set of checkpoints React knows to be permanently finished.
   * Their triggers switch off immediately, which is what stops a restored
   * Checkpoint 1 from reopening its quiz on the way past — and, because the two
   * sets stay separate, clearing saved progress switches them back on.
   */
  private applyCompletedCheckpoints(indexes: readonly number[]): void {
    this.durableCheckpoints = new Set(indexes);
    this.syncCheckpointZones();
  }

  /** A zone is live only if neither this run nor saved progress has used it. */
  private syncCheckpointZones(): void {
    this.checkpointZones.forEach((zone, index) => {
      zone.body.enable =
        !this.completedCheckpoints.has(index) &&
        !this.durableCheckpoints.has(index);
    });
  }

  /**
   * Retry: clears every live hazard and drops the cat back at the furthest
   * checkpoint it has durably completed.
   *
   * Nothing is rebuilt — the same bat group, wall group, ring graphics and
   * colliders are reused, so a retry cannot duplicate a Phaser object or stack
   * a second listener. Saved progress (a finished quiz or puzzle) is untouched,
   * so neither dialog reopens on the way past.
   */
  private restartLevel(): void {
    this.isDead = false;
    this.finishTriggered = false;
    // Session progress resets, saved progress does not.
    this.completedCheckpoints = new Set();
    this.syncCheckpointZones();

    // Old enemies and any temporary wall go first, then the encounter returns
    // to `inactive` — which also relocks the finish line and restores normal
    // speed, so the sequence has to be beaten again like any other obstacle.
    this.clearAllBats();
    this.resetFinalEncounter();

    const spawnX = this.respawnX();
    // Everything already walked past stays used up, so respawning deep into the
    // level does not spawn every earlier encounter at once.
    this.armEncountersFrom(spawnX);
    this.resetPlayer(spawnX);
    // Snaps the camera onto the respawn point before handing follow back to the
    // usual per-frame lerp.
    this.updateCamera(true);
  }
}
