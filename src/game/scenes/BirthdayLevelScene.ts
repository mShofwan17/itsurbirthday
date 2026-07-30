import Phaser from "phaser";

import { birthdayAssets, birthdayConfig, birthdayTheme } from "@/config/birthday";
import type { BirthdayThemeMode } from "@/lib/themeStorage";
import { DEFAULT_THEME_MODE } from "@/lib/themeStorage";

import type { GameBridge, SceneController } from "../bridge";
import {
  CAMERA,
  CHECKPOINT_XS,
  COYOTE_MS,
  DEATH_Y,
  DESIGN_VIEW_HEIGHT,
  FINISH_X,
  FLAG,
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
} as const;

const ANIM = {
  playerWalk: "birthday-player-walk-anim",
  flag: "birthday-flag-anim",
} as const;

const DEPTH = {
  sky: 0,
  groundFill: 5,
  ground: 10,
  finish: 12,
  flag: 14,
  decor: 15,
  player: 20,
  particles: 25,
} as const;

/** Visual pose of the character. Physics never depends on this. */
type PlayerVisualState = "idle" | "walking" | "jumping" | "falling" | "dead";

type DynamicRectangle = Phaser.GameObjects.Rectangle & {
  body: Phaser.Physics.Arcade.Body;
};

type StaticRectangle = Phaser.GameObjects.Rectangle & {
  body: Phaser.Physics.Arcade.StaticBody;
};

type PlayerKeys = Record<
  "left" | "right" | "up" | "a" | "d" | "w" | "space",
  Phaser.Input.Keyboard.Key
>;

/** Keys captured while playing, so they never scroll the page or hit a button. */
const CAPTURED_KEYS = [
  Phaser.Input.Keyboard.KeyCodes.LEFT,
  Phaser.Input.Keyboard.KeyCodes.RIGHT,
  Phaser.Input.Keyboard.KeyCodes.UP,
  Phaser.Input.Keyboard.KeyCodes.SPACE,
];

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
  private lastGroundedAt = Number.NEGATIVE_INFINITY;

  private cameraCenterX = 0;
  private cameraCenterY = 0;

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
    this.ensurePlayerTexture();
    this.createAnimations();
    this.createPlayerBody();
    this.createTerrain();
    this.createPlayerSprite();
    this.createCheckpoints();
    this.createFinish();
    this.registerKeys();

    this.resetPlayer();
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

    // Opposite keys cancel instead of one silently winning.
    const direction = Number(right) - Number(left);
    body.setVelocityX(direction * birthdayConfig.gameplay.moveSpeed);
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

  private updateVisualState(): void {
    const body = this.playerBody.body;
    const onFloor = body.onFloor();

    let next: PlayerVisualState;
    if (!onFloor) {
      next = body.velocity.y < 0 ? "jumping" : "falling";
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
    if (!this.gameplayActive || this.isDead || this.finishTriggered) {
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

  private resetPlayer(): void {
    const startY = GROUND_SURFACE_Y - PLAYER_BODY.height / 2;
    this.playerBody.body.reset(birthdayConfig.gameplay.startX, startY);
    this.playerBody.body.setVelocity(0, 0);
    this.facing = 1;
    this.jumpHeld = false;
    this.lastGroundedAt = Number.NEGATIVE_INFINITY;
    this.applyVisualState("idle");
    this.syncSprite();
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

  /** Full level reset without rebuilding the scene, so nothing is duplicated. */
  private restartLevel(): void {
    this.isDead = false;
    this.finishTriggered = false;
    // Session progress resets, saved progress does not.
    this.completedCheckpoints = new Set();
    this.syncCheckpointZones();

    if (this.finishZone) {
      this.finishZone.body.enable = true;
    }

    this.resetPlayer();
    this.updateCamera(true);
  }
}
