import { useCallback, useEffect, useRef, useState } from "react";
import type { CSSProperties, KeyboardEvent, PointerEvent } from "react";

import { birthdayConfig } from "@/config/birthday";
import { usePrefersReducedMotion } from "@/hooks/usePrefersReducedMotion";

/**
 * The six resting places for the "No" button.
 *
 * They are expressed relative to the escape field — a fixed-size box that sits
 * *below* the "Yes" button and inside the dialog padding. Because every slot is
 * defined against that box, the button is structurally unable to reach the
 * dialog text, the "Yes" button, the dialog edge or the viewport edge, at any
 * screen size. The `max(0px, ...)` guards keep the right-hand column inside the
 * field even if it is ever narrower than the button itself.
 */
const NO_SLOTS = [
  { row: 0, left: "0px", top: "0px" },
  { row: 0, left: "max(0px, calc(50% - 5rem))", top: "0px" },
  { row: 0, left: "max(0px, calc(100% - 10rem))", top: "0px" },
  { row: 1, left: "0px", top: "3.25rem" },
  { row: 1, left: "max(0px, calc(50% - 5rem))", top: "3.25rem" },
  { row: 1, left: "max(0px, calc(100% - 10rem))", top: "3.25rem" },
] as const;

/** Stops the button flickering between slots when the pointer chases it. */
const DODGE_COOLDOWN_MS = 260;

/** Distance at which the button starts running away, relative to its width. */
const DODGE_PROXIMITY = 0.75;

/** The label only advances every other dodge, so it stays readable. */
const DODGES_PER_LABEL = 2;

const pickSlot = (current: number, sameRowOnly: boolean): number => {
  const candidates = NO_SLOTS.map((_, index) => index).filter(
    (index) =>
      index !== current &&
      (!sameRowOnly || NO_SLOTS[index].row === NO_SLOTS[current].row),
  );

  if (candidates.length === 0) {
    return current;
  }
  return candidates[Math.floor(Math.random() * candidates.length)];
};

type ConfirmStartDialogProps = {
  onConfirm: () => void;
};

export function ConfirmStartDialog({ onConfirm }: ConfirmStartDialogProps) {
  const { confirm } = birthdayConfig;
  const prefersReducedMotion = usePrefersReducedMotion();

  const yesRef = useRef<HTMLButtonElement>(null);
  const noRef = useRef<HTMLButtonElement>(null);
  const lastDodgeRef = useRef(0);

  const [slot, setSlot] = useState(2);
  const [dodges, setDodges] = useState(0);

  // "Yes" is the only real control, so it holds focus from the moment the
  // dialog opens.
  useEffect(() => {
    yesRef.current?.focus();
  }, []);

  const dodge = useCallback(() => {
    const now = Date.now();
    if (now - lastDodgeRef.current < DODGE_COOLDOWN_MS) {
      return;
    }
    lastDodgeRef.current = now;

    // With reduced motion the button still escapes, it just shuffles within its
    // current row instead of leaping across the dialog.
    setSlot((current) => pickSlot(current, prefersReducedMotion));
    setDodges((count) => count + 1);
  }, [prefersReducedMotion]);

  const handleFieldPointerMove = useCallback(
    (event: PointerEvent<HTMLDivElement>) => {
      const button = noRef.current;
      if (!button) {
        return;
      }

      const rect = button.getBoundingClientRect();
      const dx = event.clientX - (rect.left + rect.width / 2);
      const dy = event.clientY - (rect.top + rect.height / 2);
      if (Math.hypot(dx, dy) < rect.width * DODGE_PROXIMITY) {
        dodge();
      }
    },
    [dodge],
  );

  /** On touch, moving before the click resolves is what makes it unpressable. */
  const handleNoPointerDown = useCallback(
    (event: PointerEvent<HTMLButtonElement>) => {
      event.preventDefault();
      dodge();
    },
    [dodge],
  );

  const handleNoFocus = useCallback(() => {
    dodge();
    yesRef.current?.focus();
  }, [dodge]);

  /** Belt and braces: the No action can never be triggered from the keyboard. */
  const handleNoKeyDown = useCallback(
    (event: KeyboardEvent<HTMLButtonElement>) => {
      event.preventDefault();
      yesRef.current?.focus();
    },
    [],
  );

  const position = NO_SLOTS[slot];
  const noStyle: CSSProperties = { left: position.left, top: position.top };
  const noLabel =
    confirm.noLabels[
      Math.floor(dodges / DODGES_PER_LABEL) % confirm.noLabels.length
    ];

  return (
    <div className="absolute inset-0 z-50 flex items-center justify-center p-3 sm:p-6">
      <div
        aria-hidden="true"
        className="bd-scrim absolute inset-0 bg-bd-warm-brown/25 backdrop-blur-[2px]"
      />

      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="birthday-confirm-title"
        aria-describedby="birthday-confirm-message"
        className="bd-shadow-card relative max-h-full w-full max-w-[30rem] overflow-y-auto rounded-[2rem] bg-linear-to-br from-bd-soft-pink via-white/80 to-bd-peach p-[3px]"
      >
        <div className="bd-card bd-pixel-frame rounded-[calc(2rem-3px)] bg-bd-cream/94 px-6 py-7 text-center backdrop-blur-md sm:px-9 sm:py-8">
          <h2
            id="birthday-confirm-title"
            className="bd-card-title font-display text-2xl font-extrabold text-bd-deep-rose sm:text-3xl"
          >
            {confirm.title}
          </h2>

          <p
            id="birthday-confirm-message"
            className="bd-card-message mt-3 text-[0.95rem] leading-relaxed text-bd-warm-brown"
          >
            {confirm.message}
          </p>

          <button
            ref={yesRef}
            type="button"
            onClick={onConfirm}
            className="bd-card-button bd-shadow-button mt-6 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-linear-to-r from-bd-deep-rose to-bd-deep-orange px-8 font-pixel text-[0.7rem] leading-none text-white transition duration-200 hover:-translate-y-0.5 hover:brightness-110 focus-visible:outline-4 focus-visible:outline-offset-[3px] focus-visible:outline-bd-warm-brown active:translate-y-0 active:brightness-95"
          >
            <span aria-hidden="true">♥</span>
            {confirm.yesLabel}
          </button>

          {/* The escape field: the No button can only ever live in here. */}
          <div
            onPointerMove={handleFieldPointerMove}
            className="bd-escape-field relative mt-4 h-24"
          >
            <button
              ref={noRef}
              type="button"
              // Decorative: it has no action, and the note below explains the
              // joke to anyone who cannot see it run away.
              aria-hidden="true"
              tabIndex={-1}
              style={noStyle}
              onPointerEnter={dodge}
              onPointerDown={handleNoPointerDown}
              onClick={dodge}
              onFocus={handleNoFocus}
              onKeyDown={handleNoKeyDown}
              className="bd-no-button absolute inline-flex h-11 w-40 max-w-full touch-none items-center justify-center rounded-xl border-2 border-bd-coral bg-white/85 px-3 text-sm font-bold text-bd-deep-rose"
            >
              {noLabel}
            </button>
          </div>

          <p className="text-[0.7rem] leading-relaxed text-bd-warm-brown/75">
            The “No” button is feeling shy today — {confirm.yesLabel} is the only
            way in.
          </p>
        </div>
      </div>
    </div>
  );
}
