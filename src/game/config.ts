import Phaser from "phaser";

import { birthdayConfig, birthdayTheme } from "@/config/birthday";

import type { GameBridge } from "./bridge";
import { BirthdayLevelScene } from "./scenes/BirthdayLevelScene";

/**
 * Builds the Phaser game for the birthday level.
 *
 * Must only be called in the browser — `Phaser.Game` touches `window`,
 * `document` and `canvas` on construction.
 */
export function createBirthdayGame(
  parent: HTMLElement,
  bridge: GameBridge,
): Phaser.Game {
  return new Phaser.Game({
    type: Phaser.AUTO,
    parent,
    banner: false,
    // Painted before anything loads, so the canvas is never blank or broken.
    backgroundColor: birthdayTheme.skyFallbackTop,
    // The canvas must not steal focus from the React dialogs; keyboard input is
    // read from the global handler that Phaser installs either way.
    autoFocus: false,
    input: { keyboard: true, mouse: false, touch: false },
    // RESIZE keeps the canvas exactly the size of its parent element; the scene
    // then zooms the camera so the same slice of world stays visible.
    scale: { mode: Phaser.Scale.RESIZE, width: "100%", height: "100%" },
    physics: {
      default: "arcade",
      arcade: { gravity: { x: 0, y: birthdayConfig.gameplay.gravity } },
    },
    scene: [new BirthdayLevelScene(bridge)],
  });
}
