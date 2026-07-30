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
  /**
   * Plays the timing-ring success boom once, restarting from zero — the same
   * one-shot shape as the failure sound, just outside the phase machine since
   * it can fire mid-"gameplay" rather than on a phase transition.
   */
  playBoom: () => void;
  /**
   * True once the finish sting has played all the way through — or has proved
   * it never will, because it failed to load, the browser refused to play it, or
   * it stalled. The final letter's open button waits on this, so the flag has to
   * become true on *every* one of those paths: a false that never flips would
   * leave the letter permanently unreachable.
   */
  isFinishComplete: boolean;
  /**
   * Whole seconds left on the finish sting, for the countdown on the locked
   * letter button. `null` whenever there is no meaningful number to show — the
   * sting has finished, or the browser has not reported a duration yet — so the
   * UI can fall back to wording alone rather than printing a placeholder.
   */
  finishRemainingSeconds: number | null;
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

/**
 * Backstop waits for the finish sting, used only if `ended` never fires. The
 * margin covers the fade-in and any playback drift; the fallback applies when
 * the browser has not reported a duration yet and comfortably outlasts the ~5s
 * file.
 */
const FINISH_WATCHDOG_MARGIN_MS = 1500;
const FINISH_WATCHDOG_FALLBACK_MS = 12000;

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
    // Clamped at *both* ends. A rAF timestamp is the frame's start time, which
    // can predate the `performance.now()` taken while this fade was being set
    // up, so the first step can arrive with a slightly negative elapsed time —
    // and on a fade up from silence that drove `volume` fractionally below zero,
    // which throws `IndexSizeError`.
    const t = Math.min(1, Math.max(0, (now - startedAt) / durationMs));
    audio.volume = Math.min(1, Math.max(0, start + (target - start) * t));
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
  const boomRef = useRef<HTMLAudioElement | null>(null);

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

  /**
   * Backstop for the finish sting: if `ended` never arrives — a stalled stream,
   * a decode that dies mid-playback — this still releases the letter rather than
   * stranding the player on a greyed-out button.
   */
  const finishWatchdogRef = useRef<number | null>(null);

  const [isMuted, setIsMuted] = useState(false);
  const [idleAvailable, setIdleAvailable] = useState(true);
  const [gameplayAvailable, setGameplayAvailable] = useState(true);
  const [finishAvailable, setFinishAvailable] = useState(true);
  const [idlePlaying, setIdlePlaying] = useState(false);
  const [gameplayEverPlayed, setGameplayEverPlayed] = useState(false);
  const [finishPlaying, setFinishPlaying] = useState(false);

  /**
   * Which visit to the finish screen this is, and which visit's sting has
   * actually finished. Comparing the two is what makes the flag fall back to
   * `false` for a second playthrough on its own, with no reset write — so the
   * transition effect below never has to call `setState` synchronously.
   *
   * The counter is advanced *during render* (React's "adjust state when props
   * change" pattern, which re-renders before committing) rather than from the
   * effect. Advancing it afterwards would leave one committed render where the
   * previous run's completion still compared equal — a frame with the open
   * button live.
   */
  const [finishVisit, setFinishVisit] = useState(0);
  const [completedFinishVisit, setCompletedFinishVisit] = useState(0);
  /**
   * Countdown for the locked letter button, tagged with the visit it belongs to
   * so a value left over from a previous playthrough is never displayed.
   *
   * Held in whole seconds rather than milliseconds on purpose: the `timeupdate`
   * that feeds it fires several times a second, and storing seconds lets the
   * setter bail out unless the digit actually changed — one re-render per second
   * instead of four.
   */
  const [finishCountdown, setFinishCountdown] = useState<{
    visit: number;
    seconds: number;
  } | null>(null);
  const [renderedPhase, setRenderedPhase] = useState<BirthdayAudioPhase | null>(
    null,
  );
  if (renderedPhase !== phase) {
    setRenderedPhase(phase);
    if (phase === "finish") {
      setFinishVisit((visit) => visit + 1);
    }
  }
  const finishComplete =
    phase === "finish" && completedFinishVisit === finishVisit;

  // Every element, every listener and the unlock fallback: created once.
  useEffect(() => {
    const idle = new Audio(birthdayConfig.assets.idleMusic);
    const gameplay = new Audio(birthdayConfig.assets.gameplayMusic);
    const failure = new Audio(birthdayConfig.assets.failureSound);
    const finish = new Audio(birthdayConfig.assets.finishSound);
    const boom = new Audio(birthdayConfig.assets.bossCrashSound);

    idle.loop = true;
    gameplay.loop = true;
    failure.loop = false;
    finish.loop = false;
    boom.loop = false;

    idle.volume = volumes.idleMusicVolume;
    gameplay.volume = volumes.gameplayMusicVolume;
    failure.volume = volumes.failureVolume;
    finish.volume = volumes.finishVolume;
    boom.volume = volumes.bossCrashVolume;

    for (const element of [idle, gameplay, failure, finish, boom]) {
      element.preload = "auto";
    }

    idleRef.current = idle;
    gameplayRef.current = gameplay;
    failureRef.current = failure;
    finishRef.current = finish;
    boomRef.current = boom;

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
      if (finishWatchdogRef.current !== null) {
        window.clearTimeout(finishWatchdogRef.current);
        finishWatchdogRef.current = null;
      }

      for (const [element, onError, onPlaying] of [
        [idle, handleIdleError, handleIdlePlaying],
        [gameplay, handleGameplayError, handleGameplayPlaying],
        [finish, handleFinishError, handleFinishPlaying],
      ] as const) {
        element.removeEventListener("error", onError);
        element.removeEventListener("playing", onPlaying);
      }

      for (const element of [idle, gameplay, failure, finish, boom]) {
        element.pause();
        // Drops the buffered file instead of leaving it decoded in memory.
        element.removeAttribute("src");
        element.load();
      }

      idleRef.current = null;
      gameplayRef.current = null;
      failureRef.current = null;
      finishRef.current = null;
      boomRef.current = null;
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

    const clearFinishWatchdog = () => {
      if (finishWatchdogRef.current !== null) {
        window.clearTimeout(finishWatchdogRef.current);
        finishWatchdogRef.current = null;
      }
    };

    /** The finish sting is over, or never going to happen. */
    const markFinishComplete = () => {
      clearFinishWatchdog();
      setCompletedFinishVisit(finishVisit);
    };

    // Any phase change invalidates a watchdog armed by a previous finish.
    clearFinishWatchdog();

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
        // The letter is already locked for this visit — `finishVisit` moved
        // ahead of `completedFinishVisit` during render — so nothing needs
        // resetting here. It unlocks only via `markFinishComplete` below.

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
          // Played all the way through: this is the path that releases the
          // letter's open button in the ordinary case.
          markFinishComplete();
          resumeGameplayAfterFinish();
        };

        // Same strictly-sequential handoff as idle → gameplay: finish only
        // starts once gameplay has fully faded out and paused.
        const startFinish = () => {
          if (!finish || !finishAvailable) {
            // No finish audio at all: never leave the game silently paused, and
            // never leave the letter waiting on a sound that cannot arrive.
            markFinishComplete();
            resumeGameplayAfterFinish();
            return;
          }

          finish.pause();
          finish.currentTime = 0;
          finish.volume = 0;

          // Feeds the countdown on the locked letter button. Driven by the
          // element's own clock, so it stays honest if playback drifts, stalls
          // or is paused by the browser.
          const handleFinishProgress = () => {
            const total = finish.duration;
            if (!Number.isFinite(total) || total <= 0) {
              return;
            }
            const seconds = Math.max(
              0,
              Math.ceil(total - finish.currentTime),
            );
            setFinishCountdown((current) =>
              // Same object back when the digit has not moved, so a listener
              // firing four times a second costs one render per second.
              current && current.visit === finishVisit && current.seconds === seconds
                ? current
                : { visit: finishVisit, seconds },
            );
          };

          // At most one set of listeners ever: a fresh finish-phase entry always
          // removes whichever ones a previous playthrough left, before attaching
          // its own.
          finishEndedCleanupRef.current?.();
          finish.addEventListener("ended", handleFinishEnded);
          finish.addEventListener("timeupdate", handleFinishProgress);
          finish.addEventListener("loadedmetadata", handleFinishProgress);
          finishEndedCleanupRef.current = () => {
            finish.removeEventListener("ended", handleFinishEnded);
            finish.removeEventListener("timeupdate", handleFinishProgress);
            finish.removeEventListener("loadedmetadata", handleFinishProgress);
          };

          // Seed it immediately where the duration is already known, so the
          // countdown is there on the first frame instead of a beat later.
          handleFinishProgress();

          void safePlay(finish).then((started) => {
            if (started) {
              finishFadeRef.current?.();
              finishFadeRef.current = fadeVolume(
                finish,
                volumes.finishVolume,
                volumes.fadeMs,
              );

              // Arm the backstop from the real duration where the browser has
              // reported it, plus a margin for the fade-in and any drift. If
              // metadata has not landed yet, fall back to a flat wait that
              // still comfortably outlasts the ~5s file.
              const remainingMs =
                Number.isFinite(finish.duration) && finish.duration > 0
                  ? (finish.duration - finish.currentTime) * 1000
                  : FINISH_WATCHDOG_FALLBACK_MS;
              finishWatchdogRef.current = window.setTimeout(() => {
                finishWatchdogRef.current = null;
                setCompletedFinishVisit(finishVisit);
              }, remainingMs + FINISH_WATCHDOG_MARGIN_MS);
              return;
            }

            // The browser rejected play() (e.g. a stricter autoplay policy):
            // the "ended" event will now never fire, so resume immediately
            // instead of leaving gameplay paused forever — and release the
            // letter, which would otherwise wait on a sound that never plays.
            finishEndedCleanupRef.current?.();
            finishEndedCleanupRef.current = null;
            markFinishComplete();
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
    // Read by `markFinishComplete`, so it has to be current. Re-running on it is
    // harmless: the `previous === phase` guard above turns any run that is not a
    // real phase change into a no-op, so no track is ever restarted.
    finishVisit,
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
      boomRef.current,
    ]) {
      if (element) {
        element.muted = next;
      }
    }
  }, [isMuted]);

  /** Restarted from the beginning every time, same as the failure one-shot. */
  const playBoom = useCallback(() => {
    const boom = boomRef.current;
    if (!boom) {
      return;
    }
    boom.pause();
    boom.currentTime = 0;
    void safePlay(boom);
  }, []);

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

  // Only shown while the button is still locked, and only for this visit — a
  // countdown from a previous playthrough is never displayed.
  const finishRemainingSeconds =
    !finishComplete && finishCountdown?.visit === finishVisit
      ? finishCountdown.seconds
      : null;

  // Stable identity so consumers can safely depend on the controller.
  return useMemo(
    () => ({
      isMuted,
      toggleMute,
      isPlaying,
      isAvailable,
      playBoom,
      isFinishComplete: finishComplete,
      finishRemainingSeconds,
    }),
    [
      isMuted,
      toggleMute,
      isPlaying,
      isAvailable,
      playBoom,
      finishComplete,
      finishRemainingSeconds,
    ],
  );
}
