"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { birthdayConfig } from "@/config/birthday";

/**
 * The four moments of the experience that own their own sound. Several
 * `GamePhase` values collapse onto the same `BirthdayAudioPhase` — "playing",
 * "quiz" and "puzzle" are all "gameplay" — which is what makes moving between
 * them a no-op for audio: the effect below only reacts when this value
 * actually *changes*, so switching among grouped phases never touches a track.
 */
export type BirthdayAudioPhase = "idle" | "gameplay" | "failure" | "finish";

export type BirthdayAudio = {
  isMuted: boolean;
  toggleMute: () => void;
  /** True once the track for the current phase has actually started playing. */
  isPlaying: boolean;
  /** False once that track has proved unplayable, so no dead control is shown. */
  isAvailable: boolean;
};

/**
 * Events that count as the "first interaction" a browser needs before it will
 * allow audible playback. `pointermove` is included because moving the mouse
 * over the welcome card is enough on desktop, so the music usually starts
 * before the visitor clicks anything. Only the idle track needs this — by the
 * time gameplay, failure or finish audio is due, the player has already
 * clicked through several buttons, well inside the browser's activation
 * window.
 */
const UNLOCK_EVENTS = [
  "pointerdown",
  "pointermove",
  "click",
  "touchstart",
  "keydown",
] as const;

/** A rejected `play()` must never surface as an unhandled rejection. */
const safePlay = (audio: HTMLAudioElement): Promise<boolean> =>
  audio.play().then(
    () => true,
    () => false,
  );

const stopAndRewind = (audio: HTMLAudioElement): void => {
  audio.pause();
  audio.currentTime = 0;
};

/**
 * Fades `audio.volume` to `target` over `durationMs`, using
 * `requestAnimationFrame` rather than a timer library — the task explicitly
 * asks not to reach for a heavy audio dependency just for this. Returns a
 * cancel function; callers keep the latest one per element so a new fade
 * always cancels whichever fade was already in flight on that element,
 * instead of the two fighting over the volume value.
 */
function fadeVolume(
  audio: HTMLAudioElement,
  target: number,
  durationMs: number,
  onComplete?: () => void,
): () => void {
  const start = audio.volume;
  const startedAt = performance.now();
  let frameId = 0;
  let cancelled = false;

  const step = (now: number) => {
    if (cancelled) {
      return;
    }
    const t = Math.min(1, (now - startedAt) / durationMs);
    audio.volume = start + (target - start) * t;
    if (t < 1) {
      frameId = requestAnimationFrame(step);
    } else {
      onComplete?.();
    }
  };

  frameId = requestAnimationFrame(step);
  return () => {
    cancelled = true;
    cancelAnimationFrame(frameId);
  };
}

/**
 * The one audio system for the whole game: idle welcome music, gameplay
 * music, and the two one-shot effects, all driven by a single
 * `BirthdayAudioPhase`.
 *
 * All four `HTMLAudioElement`s are created once, in an effect (never during
 * render, so there is no `Audio` on the server and no hydration mismatch),
 * and torn down on unmount. The phase-transition effect is the only place
 * that starts, stops, fades or rewinds anything, so two phase changes can
 * never fight over the same track.
 */
export function useBirthdayAudio(phase: BirthdayAudioPhase): BirthdayAudio {
  const { audio: volumes } = birthdayConfig;

  const idleRef = useRef<HTMLAudioElement | null>(null);
  const gameplayRef = useRef<HTMLAudioElement | null>(null);
  const failureRef = useRef<HTMLAudioElement | null>(null);
  const finishRef = useRef<HTMLAudioElement | null>(null);

  /** The latest in-flight fade per element, so a new one always wins cleanly. */
  const idleFadeRef = useRef<(() => void) | null>(null);
  const gameplayFadeRef = useRef<(() => void) | null>(null);
  const finishFadeRef = useRef<(() => void) | null>(null);

  /**
   * Removes whichever `finish` "ended" listener is currently attached, if any.
   * There is at most one at a time: a fresh finish-phase entry always calls
   * this before attaching its own, so a second playthrough can never stack a
   * second listener onto the same long-lived element.
   */
  const finishEndedCleanupRef = useRef<(() => void) | null>(null);

  const [isMuted, setIsMuted] = useState(false);
  const [idleAvailable, setIdleAvailable] = useState(true);
  const [gameplayAvailable, setGameplayAvailable] = useState(true);
  const [finishAvailable, setFinishAvailable] = useState(true);
  const [idlePlaying, setIdlePlaying] = useState(false);
  const [gameplayEverPlayed, setGameplayEverPlayed] = useState(false);
  const [finishPlaying, setFinishPlaying] = useState(false);

  // Every element, every listener and the unlock fallback: created once.
  useEffect(() => {
    const idle = new Audio(birthdayConfig.assets.idleMusic);
    const gameplay = new Audio(birthdayConfig.assets.gameplayMusic);
    const failure = new Audio(birthdayConfig.assets.failureSound);
    const finish = new Audio(birthdayConfig.assets.finishSound);

    idle.loop = true;
    gameplay.loop = true;
    failure.loop = false;
    finish.loop = false;

    idle.volume = volumes.idleMusicVolume;
    gameplay.volume = volumes.gameplayMusicVolume;
    failure.volume = volumes.failureVolume;
    finish.volume = volumes.finishVolume;

    for (const element of [idle, gameplay, failure, finish]) {
      element.preload = "auto";
    }

    idleRef.current = idle;
    gameplayRef.current = gameplay;
    failureRef.current = failure;
    finishRef.current = finish;

    const handleIdleError = () => setIdleAvailable(false);
    const handleGameplayError = () => setGameplayAvailable(false);
    const handleFinishError = () => setFinishAvailable(false);
    const handleIdlePlaying = () => setIdlePlaying(true);
    const handleGameplayPlaying = () => setGameplayEverPlayed(true);
    const handleFinishPlaying = () => setFinishPlaying(true);

    idle.addEventListener("error", handleIdleError);
    gameplay.addEventListener("error", handleGameplayError);
    finish.addEventListener("error", handleFinishError);
    idle.addEventListener("playing", handleIdlePlaying);
    gameplay.addEventListener("playing", handleGameplayPlaying);
    finish.addEventListener("playing", handleFinishPlaying);

    // Only the idle track attempts to start itself here; everything else is
    // driven by the phase-transition effect below, which reacts to whichever
    // phase the app already opens in.
    let unlockAttached = false;
    let attemptInFlight = false;
    let lastAttemptAt = 0;

    function handleUnlock(): void {
      // `pointermove` fires continuously and is not a user-activation gesture
      // on its own, so attempts are throttled instead of one per mouse move.
      const now = Date.now();
      if (attemptInFlight || now - lastAttemptAt < 400) {
        return;
      }
      attemptInFlight = true;
      lastAttemptAt = now;

      void safePlay(idle).then((started) => {
        attemptInFlight = false;
        if (started) {
          detachUnlock();
        }
      });
    }

    function detachUnlock(): void {
      if (!unlockAttached) {
        return;
      }
      unlockAttached = false;
      for (const type of UNLOCK_EVENTS) {
        window.removeEventListener(type, handleUnlock);
      }
    }

    function attachUnlock(): void {
      if (unlockAttached) {
        return;
      }
      unlockAttached = true;
      for (const type of UNLOCK_EVENTS) {
        window.addEventListener(type, handleUnlock, { passive: true });
      }
    }

    // Try immediately, while the welcome screen is going up. If the browser
    // blocks it, the very first interaction anywhere on the page starts it.
    void safePlay(idle).then((started) => {
      if (!started) {
        attachUnlock();
      }
    });

    return () => {
      detachUnlock();
      idleFadeRef.current?.();
      gameplayFadeRef.current?.();
      finishFadeRef.current?.();
      finishEndedCleanupRef.current?.();
      finishEndedCleanupRef.current = null;

      for (const [element, onError, onPlaying] of [
        [idle, handleIdleError, handleIdlePlaying],
        [gameplay, handleGameplayError, handleGameplayPlaying],
        [finish, handleFinishError, handleFinishPlaying],
      ] as const) {
        element.removeEventListener("error", onError);
        element.removeEventListener("playing", onPlaying);
      }

      for (const element of [idle, gameplay, failure, finish]) {
        element.pause();
        // Drops the buffered file instead of leaving it decoded in memory.
        element.removeAttribute("src");
        element.load();
      }

      idleRef.current = null;
      gameplayRef.current = null;
      failureRef.current = null;
      finishRef.current = null;
    };
    // Sources and volumes are fixed config, not props — this runs exactly once.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // The one place every transition happens, keyed on the phase actually
  // changing rather than on every render.
  const previousPhaseRef = useRef<BirthdayAudioPhase | null>(null);
  useEffect(() => {
    const idle = idleRef.current;
    const gameplay = gameplayRef.current;
    const failure = failureRef.current;
    const finish = finishRef.current;
    const previous = previousPhaseRef.current;
    previousPhaseRef.current = phase;

    // First mount: nothing to leave, the idle-start attempt above already
    // covers "idle" and there is no valid path that opens on another phase.
    if (previous === null) {
      return;
    }
    if (previous === phase) {
      return;
    }

    switch (phase) {
      case "idle": {
        // The only path back to "idle" from anywhere but first mount is a full
        // "Mainkan Lagi" reset from the finished screen — prep everything for
        // the next fresh game.
        if (previous === "finish" && finish && gameplay) {
          // Whether finish had already ended naturally (gameplay already
          // resumed and fading back in) or was still playing, both must stop:
          // cancel the "ended" listener first so a resume can never fire after
          // this reset, then cancel any in-flight fades before rewinding.
          finishEndedCleanupRef.current?.();
          finishEndedCleanupRef.current = null;
          finishFadeRef.current?.();
          gameplayFadeRef.current?.();
          stopAndRewind(finish);
          stopAndRewind(gameplay);
        }
        if (idle && idleAvailable) {
          idleFadeRef.current?.();
          idle.currentTime = 0;
          idle.volume = volumes.idleMusicVolume;
          void safePlay(idle);
        }
        break;
      }

      case "gameplay": {
        if (previous === "idle" && idle && gameplay) {
          // Strictly sequential, not a crossfade: gameplay only ever starts
          // once idle has finished fading out and been paused, so the two
          // background tracks are never simultaneously audible.
          idleFadeRef.current?.();
          idleFadeRef.current = fadeVolume(idle, 0, volumes.fadeMs, () => {
            idle.pause();
            if (!gameplayAvailable) {
              return;
            }
            gameplay.volume = 0;
            void safePlay(gameplay).then((started) => {
              if (started) {
                gameplayFadeRef.current?.();
                gameplayFadeRef.current = fadeVolume(
                  gameplay,
                  volumes.gameplayMusicVolume,
                  volumes.fadeMs,
                );
              }
            });
          });
        } else if (previous === "failure" && gameplay) {
          // Never paused, only ducked — this is a volume restore, not a resume.
          gameplayFadeRef.current?.();
          gameplayFadeRef.current = fadeVolume(
            gameplay,
            volumes.gameplayMusicVolume,
            volumes.fadeMs,
          );
        }
        break;
      }

      case "failure": {
        if (gameplay) {
          gameplayFadeRef.current?.();
          gameplayFadeRef.current = fadeVolume(
            gameplay,
            volumes.gameplayDuckVolume,
            volumes.fadeMs,
          );
        }
        // Restarted from the beginning for every new game-over, regardless of
        // how far a previous play reached.
        if (failure) {
          failure.pause();
          failure.currentTime = 0;
          void safePlay(failure);
        }
        break;
      }

      case "finish": {
        // Resumes gameplay from wherever it was paused — never rewound, and
        // never resumed at full volume in one jump — whether that's because
        // finish.mp3 finished naturally, failed to load, or was rejected by
        // the browser. `gameplay.currentTime` is never touched anywhere in
        // this case, which is what makes the resume land exactly where
        // finish.mp3 first paused it.
        const resumeGameplayAfterFinish = () => {
          if (!gameplay || !gameplayAvailable) {
            return;
          }
          gameplayFadeRef.current?.();
          gameplay.volume = 0;
          // A muted element still "plays" silently — resuming never forces
          // audible sound while the global mute preference is on.
          void safePlay(gameplay).then((started) => {
            if (started) {
              gameplayFadeRef.current?.();
              gameplayFadeRef.current = fadeVolume(
                gameplay,
                volumes.gameplayMusicVolume,
                volumes.fadeMs,
              );
            }
          });
        };

        const handleFinishEnded = () => {
          finishEndedCleanupRef.current = null;
          resumeGameplayAfterFinish();
        };

        // Same strictly-sequential handoff as idle → gameplay: finish only
        // starts once gameplay has fully faded out and paused.
        const startFinish = () => {
          if (!finish || !finishAvailable) {
            // No finish audio at all: never leave the game silently paused.
            resumeGameplayAfterFinish();
            return;
          }

          finish.pause();
          finish.currentTime = 0;
          finish.volume = 0;

          // At most one "ended" listener ever: a fresh finish-phase entry
          // always removes whichever one a previous playthrough left, before
          // attaching its own.
          finishEndedCleanupRef.current?.();
          finish.addEventListener("ended", handleFinishEnded);
          finishEndedCleanupRef.current = () =>
            finish.removeEventListener("ended", handleFinishEnded);

          void safePlay(finish).then((started) => {
            if (started) {
              finishFadeRef.current?.();
              finishFadeRef.current = fadeVolume(
                finish,
                volumes.finishVolume,
                volumes.fadeMs,
              );
              return;
            }

            // The browser rejected play() (e.g. a stricter autoplay policy):
            // the "ended" event will now never fire, so resume immediately
            // instead of leaving gameplay paused forever.
            finishEndedCleanupRef.current?.();
            finishEndedCleanupRef.current = null;
            resumeGameplayAfterFinish();
          });
        };

        if (gameplay) {
          gameplayFadeRef.current?.();
          gameplayFadeRef.current = fadeVolume(gameplay, 0, volumes.fadeMs, () => {
            gameplay.pause();
            startFinish();
          });
        } else {
          startFinish();
        }
        break;
      }
    }
  }, [
    phase,
    gameplayAvailable,
    idleAvailable,
    finishAvailable,
    volumes.fadeMs,
    volumes.gameplayDuckVolume,
    volumes.gameplayMusicVolume,
    volumes.finishVolume,
    volumes.idleMusicVolume,
  ]);

  const toggleMute = useCallback(() => {
    const next = !isMuted;
    setIsMuted(next);
    // Applied to every element at once, including ones not currently active,
    // so a track already muted mid-fade never briefly plays out loud, and the
    // preference holds for whichever track starts next.
    for (const element of [
      idleRef.current,
      gameplayRef.current,
      failureRef.current,
      finishRef.current,
    ]) {
      if (element) {
        element.muted = next;
      }
    }
  }, [isMuted]);

  const isPlaying =
    phase === "idle"
      ? idlePlaying
      : phase === "finish"
        ? finishPlaying
        : gameplayEverPlayed;

  const isAvailable =
    phase === "idle"
      ? idleAvailable
      : phase === "finish"
        ? finishAvailable
        : gameplayAvailable;

  // Stable identity so consumers can safely depend on the controller.
  return useMemo(
    () => ({ isMuted, toggleMute, isPlaying, isAvailable }),
    [isMuted, toggleMute, isPlaying, isAvailable],
  );
}
