"use client";

import { useEffect, useRef } from "react";
import type Phaser from "phaser";

import type { GameBridge } from "@/game/bridge";

type PhaserGameProps = {
  bridge: GameBridge;
};

/**
 * Owns the Phaser canvas and nothing else. React never draws inside the canvas
 * and Phaser never draws the UI — the two only meet through `bridge`.
 */
export function PhaserGame({ bridge }: PhaserGameProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const gameRef = useRef<Phaser.Game | null>(null);

  useEffect(() => {
    let cancelled = false;

    // Imported lazily so Phaser is only ever evaluated in the browser.
    void import("@/game/config").then(({ createBirthdayGame }) => {
      // Guards the Strict Mode double-invoke: the first run's cleanup fires
      // before this resolves, and `cancelled` stops it creating a second game.
      if (cancelled || gameRef.current || !containerRef.current) {
        return;
      }
      gameRef.current = createBirthdayGame(containerRef.current, bridge);
    });

    return () => {
      cancelled = true;
      gameRef.current?.destroy(true);
      gameRef.current = null;
    };
  }, [bridge]);

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0"
    />
  );
}
