import { useEffect, useRef } from "react";

import { birthdayConfig } from "@/config/birthday";
import { useFocusTrap } from "@/hooks/useFocusTrap";

type ControlsTutorialDialogProps = {
  /** Adds the touch-control rows above the keyboard rows on a touch device. */
  isTouchDevice: boolean;
  onStart: () => void;
};

/**
 * The one-time "how to play" overlay shown right after the player confirms
 * "Yes" and before the character can move. It is an instruction only — there
 * is no practice level behind it, just the idle standby cat and the paused
 * level.
 *
 * Keyboard controls are always listed, since a desktop visitor is the most
 * common case and the mapping is harmless to show either way; the touch rows
 * are added on top for a touch device, per `useIsTouchDevice`.
 */
export function ControlsTutorialDialog({
  isTouchDevice,
  onStart,
}: ControlsTutorialDialogProps) {
  const { controlsTutorial } = birthdayConfig;

  const dialogRef = useRef<HTMLDivElement>(null);
  const startRef = useRef<HTMLButtonElement>(null);

  useFocusTrap(dialogRef, true);

  useEffect(() => {
    startRef.current?.focus();
  }, []);

  const headingId = "birthday-controls-tutorial-title";
  const supportId = "birthday-controls-tutorial-support";

  return (
    <div className="absolute inset-0 z-50 flex items-center justify-center p-3 sm:p-6">
      <div
        aria-hidden="true"
        className="bd-scrim absolute inset-0 bg-bd-warm-brown/35 backdrop-blur-[3px]"
      />

      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={headingId}
        aria-describedby={supportId}
        className="bd-shadow-card relative max-h-full w-full max-w-[28rem] overflow-y-auto rounded-[2rem] bg-linear-to-br from-bd-soft-pink via-white/80 to-bd-peach p-[3px]"
      >
        <div className="bd-card bd-pixel-frame rounded-[calc(2rem-3px)] bg-bd-cream/95 px-6 py-7 text-center backdrop-blur-md sm:px-8">
          <h2
            id={headingId}
            className="bd-card-title font-display text-2xl font-extrabold text-bd-deep-rose sm:text-3xl"
          >
            {controlsTutorial.title}
          </h2>

          {isTouchDevice && (
            <div className="mt-4">
              <p className="text-xs font-bold tracking-wide text-bd-deep-orange">
                {controlsTutorial.touchLegend}
              </p>
              <ul className="mt-2 flex flex-col gap-2 text-left">
                {controlsTutorial.touchControls.map((control) => (
                  <li key={control.label} className="flex items-center gap-3">
                    <span
                      aria-hidden="true"
                      className="bd-tutorial-key bd-tutorial-key-touch shrink-0"
                    >
                      {control.glyph}
                    </span>
                    <span className="text-sm font-semibold text-bd-warm-brown">
                      {control.label}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="mt-4">
            <p className="text-xs font-bold tracking-wide text-bd-deep-orange">
              {controlsTutorial.keyboardLegend}
            </p>
            <ul className="mt-2 flex flex-col gap-2 text-left">
              {controlsTutorial.keyboardControls.map((control) => (
                <li
                  key={control.label}
                  className="flex items-center gap-2"
                >
                  <span aria-hidden="true" className="flex shrink-0 gap-1">
                    {control.keys.map((key) => (
                      <span key={key} className="bd-tutorial-key">
                        {key}
                      </span>
                    ))}
                  </span>
                  <span className="text-sm font-semibold text-bd-warm-brown">
                    {control.keys.join(" / ")} — {control.label}
                  </span>
                </li>
              ))}
            </ul>
          </div>

          <p
            id={supportId}
            className="mt-4 text-xs leading-relaxed text-bd-warm-brown/80"
          >
            {controlsTutorial.supportingText}
          </p>

          <button
            ref={startRef}
            type="button"
            onClick={onStart}
            className="bd-card-button bd-shadow-button mt-6 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-linear-to-r from-bd-deep-rose to-bd-deep-orange px-7 font-pixel text-[0.62rem] leading-none text-white transition duration-200 hover:-translate-y-0.5 hover:brightness-110 focus-visible:outline-4 focus-visible:outline-offset-[3px] focus-visible:outline-bd-warm-brown active:translate-y-0 sm:w-auto"
          >
            <span aria-hidden="true">▶</span>
            {controlsTutorial.startLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
