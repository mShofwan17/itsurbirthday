import { useCallback } from "react";
import type { PointerEvent, ReactNode } from "react";

import { birthdayConfig } from "@/config/birthday";
import type { GameBridge, VirtualInputKey } from "@/game/bridge";

type HoldButtonProps = {
  label: string;
  bridge: GameBridge;
  input: VirtualInputKey;
  className?: string;
  children: ReactNode;
};

/**
 * A press-and-hold control. The pointer is captured on press so that sliding a
 * thumb off the button still delivers the release, and `pointercancel` is
 * handled so an interrupted gesture can never leave the cat running.
 */
function HoldButton({
  label,
  bridge,
  input,
  className = "",
  children,
}: HoldButtonProps) {
  const press = useCallback(
    (event: PointerEvent<HTMLButtonElement>) => {
      event.preventDefault();
      event.currentTarget.setPointerCapture(event.pointerId);
      bridge.setVirtualInput(input, true);
    },
    [bridge, input],
  );

  const release = useCallback(() => {
    bridge.setVirtualInput(input, false);
  }, [bridge, input]);

  return (
    <button
      type="button"
      aria-label={label}
      onPointerDown={press}
      onPointerUp={release}
      onPointerCancel={release}
      onLostPointerCapture={release}
      onContextMenu={(event) => event.preventDefault()}
      className={`bd-touch-button flex size-16 items-center justify-center rounded-2xl border-2 border-bd-soft-pink bg-white/80 text-2xl font-bold text-bd-deep-rose backdrop-blur-sm active:scale-95 active:bg-white focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-bd-warm-brown ${className}`}
    >
      <span aria-hidden="true">{children}</span>
    </button>
  );
}

type TouchControlsProps = {
  bridge: GameBridge;
  /** Presses are ignored while a dialog owns the screen. */
  disabled: boolean;
  /** Shown only while the final timing-ring sequence is up. */
  showAction: boolean;
};

/**
 * Walk controls bottom-left; jump, duck and (while the timing ring is up) the
 * action button bottom-right, all clear of the safe areas.
 */
export function TouchControls({
  bridge,
  disabled,
  showAction,
}: TouchControlsProps) {
  if (disabled) {
    return null;
  }

  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-0 z-40 flex items-end justify-between px-[max(0.75rem,env(safe-area-inset-left))] pb-[max(0.75rem,env(safe-area-inset-bottom))]">
      <div className="pointer-events-auto flex gap-3">
        <HoldButton label="Walk left" bridge={bridge} input="left">
          ←
        </HoldButton>
        <HoldButton label="Walk right" bridge={bridge} input="right">
          →
        </HoldButton>
      </div>

      <div className="pointer-events-auto flex items-end gap-3">
        {showAction && (
          <HoldButton
            label={birthdayConfig.boss.touchActionLabel}
            bridge={bridge}
            input="action"
            className="size-16 border-bd-deep-rose text-lg"
          >
            F
          </HoldButton>
        )}
        <HoldButton label="Duck" bridge={bridge} input="duck">
          ▼
        </HoldButton>
        <HoldButton
          label="Jump"
          bridge={bridge}
          input="jump"
          className="size-20 border-bd-coral text-3xl"
        >
          ▲
        </HoldButton>
      </div>
    </div>
  );
}
