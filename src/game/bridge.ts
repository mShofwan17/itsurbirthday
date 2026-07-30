import type { BirthdayThemeMode } from "@/lib/themeStorage";
import { DEFAULT_THEME_MODE } from "@/lib/themeStorage";

/**
 * The only contract between React and Phaser.
 *
 * Phaser pushes gameplay milestones out as typed events; React pushes state
 * changes in through a small command surface. Neither side reaches into the
 * other's internals, so the scene can be rewritten without touching the UI.
 */

/** The player gets two goes at the final timing ring. */
export type TimingAttempt = 1 | 2;

export type GameEvent =
  | { readonly kind: "checkpoint"; readonly index: number }
  | { readonly kind: "finish" }
  | { readonly kind: "death" }
  /**
   * The final three-bat timing challenge opening or closing. `attempt` is which
   * of the two goes is running, so the UI can switch to its "Last Chance!"
   * wording without tracking the sequence itself.
   */
  | {
      readonly kind: "boss-ring";
      readonly active: boolean;
      readonly attempt: TimingAttempt;
    }
  /** Fired once, exactly when the timing-ring press succeeds. */
  | { readonly kind: "boss-success" };

export type GameEventListener = (event: GameEvent) => void;

/** Held-button state, polled by the scene each frame instead of firing events. */
export type VirtualInput = {
  left: boolean;
  right: boolean;
  jump: boolean;
  duck: boolean;
  /** The timing-ring press — "F" on keyboard, a dedicated button on touch. */
  action: boolean;
};

export type VirtualInputKey = keyof VirtualInput;

/** Implemented by the scene and registered once it is running. */
export type SceneController = {
  readonly setGameplayActive: (active: boolean) => void;
  readonly restartLevel: () => void;
  /**
   * Marks a checkpoint as permanently done: its trigger stays disabled even
   * across a level restart, because its outcome is saved outside the session.
   */
  readonly setCompletedCheckpoints: (indexes: readonly number[]) => void;
  /**
   * Swaps the sky to the chosen mode. Both textures are preloaded, so this only
   * re-points the single existing sky image — it never builds a second one and
   * never touches the camera, the player or any progress.
   */
  readonly setThemeMode: (mode: BirthdayThemeMode) => void;
};

export class GameBridge {
  readonly virtualInput: VirtualInput = {
    left: false,
    right: false,
    jump: false,
    duck: false,
    action: false,
  };

  private controller: SceneController | null = null;
  private readonly listeners = new Set<GameEventListener>();

  /**
   * React can ask for gameplay to start — or report restored progress — before
   * Phaser has finished booting, so the latest request is remembered and
   * replayed when the scene attaches.
   */
  private gameplayActive = false;
  private completedCheckpoints: readonly number[] = [];
  private themeMode: BirthdayThemeMode = DEFAULT_THEME_MODE;

  subscribe(listener: GameEventListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  emit(event: GameEvent): void {
    for (const listener of this.listeners) {
      listener(event);
    }
  }

  attachScene(controller: SceneController): void {
    this.controller = controller;
    controller.setThemeMode(this.themeMode);
    controller.setCompletedCheckpoints(this.completedCheckpoints);
    controller.setGameplayActive(this.gameplayActive);
  }

  /**
   * Takes the controller it is detaching, because `Phaser.Game.destroy` is
   * deferred by a frame: in Strict Mode the old scene's shutdown can land after
   * the replacement scene has already attached, and a blind detach would leave
   * the new scene unreachable.
   */
  detachScene(controller: SceneController): void {
    if (this.controller !== controller) {
      return;
    }
    this.controller = null;
    this.clearVirtualInput();
  }

  setGameplayActive(active: boolean): void {
    this.gameplayActive = active;
    if (!active) {
      this.clearVirtualInput();
    }
    this.controller?.setGameplayActive(active);
  }

  restartLevel(): void {
    this.controller?.restartLevel();
  }

  setCompletedCheckpoints(indexes: readonly number[]): void {
    this.completedCheckpoints = [...indexes];
    this.controller?.setCompletedCheckpoints(this.completedCheckpoints);
  }

  setThemeMode(mode: BirthdayThemeMode): void {
    this.themeMode = mode;
    this.controller?.setThemeMode(mode);
  }

  setVirtualInput(key: VirtualInputKey, pressed: boolean): void {
    this.virtualInput[key] = pressed;
  }

  clearVirtualInput(): void {
    this.virtualInput.left = false;
    this.virtualInput.right = false;
    this.virtualInput.jump = false;
    this.virtualInput.duck = false;
    this.virtualInput.action = false;
  }
}
