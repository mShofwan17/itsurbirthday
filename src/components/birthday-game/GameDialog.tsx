import { useEffect, useRef } from "react";
import type { ReactNode } from "react";

type GameDialogProps = {
  id: string;
  title: string;
  message: string;
  /** Optional extra line, e.g. the random game-over quip. */
  aside?: string;
  /** Decorative artwork shown above the title. */
  media?: ReactNode;
  actionLabel: string;
  onAction: () => void;
};

/**
 * The cream-and-rose dialog shell shared by the checkpoint, game-over and
 * finish messages. Its single action button takes focus on open, so keyboard
 * users are never left hunting for a way forward.
 */
export function GameDialog({
  id,
  title,
  message,
  aside,
  media,
  actionLabel,
  onAction,
}: GameDialogProps) {
  const actionRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    actionRef.current?.focus();
  }, [id]);

  return (
    <div className="pointer-events-none absolute inset-0 z-50 flex items-center justify-center p-3 sm:p-6">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={`${id}-title`}
        aria-describedby={`${id}-message`}
        className="bd-shadow-card pointer-events-auto max-h-full w-full max-w-[30rem] overflow-y-auto rounded-[2rem] bg-linear-to-br from-bd-soft-pink via-white/80 to-bd-peach p-[3px]"
      >
        <div className="bd-card bd-pixel-frame rounded-[calc(2rem-3px)] bg-bd-cream/92 px-6 py-7 text-center backdrop-blur-md sm:px-9 sm:py-8">
          {media}

          <h2
            id={`${id}-title`}
            className="bd-card-title font-display text-2xl font-extrabold text-bd-deep-rose sm:text-3xl"
          >
            {title}
          </h2>

          <p
            id={`${id}-message`}
            className="bd-card-message mt-3 text-[0.95rem] leading-relaxed text-bd-warm-brown"
          >
            {message}
          </p>

          {aside && (
            <p className="mt-2 text-xs italic text-bd-warm-brown/80">{aside}</p>
          )}

          <button
            ref={actionRef}
            type="button"
            onClick={onAction}
            className="bd-card-button bd-shadow-button mt-6 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-linear-to-r from-bd-deep-rose to-bd-deep-orange px-7 font-pixel text-[0.65rem] leading-none text-white transition duration-200 hover:-translate-y-0.5 hover:brightness-110 focus-visible:outline-4 focus-visible:outline-offset-[3px] focus-visible:outline-bd-warm-brown active:translate-y-0 active:brightness-95 sm:w-auto"
          >
            {actionLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
