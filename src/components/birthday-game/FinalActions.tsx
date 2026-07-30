import { useEffect, useRef } from "react";

import { birthdayConfig } from "@/config/birthday";
import type { SaveLetterStatus } from "@/hooks/useSaveBirthdayLetter";

type FinalActionsProps = {
  saveStatus: SaveLetterStatus;
  onSave: () => void;
  /** Wipes every saved answer and returns to the welcome screen. */
  onReplay: () => void;
};

/**
 * The two ways out of the letter: keep it, or start the whole thing over.
 *
 * There is no separate reset button any more — "Mainkan Lagi" clears all saved
 * progress itself, so a second button would have been the same action twice.
 */
export function FinalActions({
  saveStatus,
  onSave,
  onReplay,
}: FinalActionsProps) {
  const letter = birthdayConfig.finalLetter;
  const saveRef = useRef<HTMLButtonElement>(null);
  /** Stops one fast double-click from firing two resets. */
  const replayedRef = useRef(false);

  useEffect(() => {
    saveRef.current?.focus();
  }, []);

  const handleReplay = () => {
    if (replayedRef.current) {
      return;
    }
    replayedRef.current = true;
    onReplay();
  };

  const isSaving = saveStatus === "saving";

  return (
    <div className="relative z-40 mt-4 flex w-full flex-col items-center gap-2">
      <div className="flex flex-wrap justify-center gap-2">
        <button
          ref={saveRef}
          type="button"
          onClick={onSave}
          disabled={isSaving}
          aria-label={letter.saveAccessibleLabel}
          className="bd-card-button bd-shadow-button inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl bg-linear-to-r from-bd-deep-rose to-bd-deep-orange px-6 font-pixel text-[0.56rem] leading-none text-white transition duration-200 hover:-translate-y-0.5 hover:brightness-110 focus-visible:outline-4 focus-visible:outline-offset-[3px] focus-visible:outline-bd-warm-brown active:translate-y-0 disabled:cursor-default disabled:opacity-70 disabled:hover:translate-y-0 disabled:hover:brightness-100"
        >
          <span aria-hidden="true">⬇</span>
          {isSaving ? letter.savingLabel : letter.saveLabel}
        </button>

        <button
          type="button"
          onClick={handleReplay}
          title={letter.replayHint}
          className="bd-puzzle-action inline-flex min-h-12 items-center rounded-2xl border-2 border-bd-soft-pink bg-white/85 px-5 text-xs font-bold text-bd-warm-brown transition duration-200 hover:border-bd-coral hover:bg-white focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-bd-warm-brown"
        >
          {letter.replayLabel}
        </button>
      </div>

      {/* Only the outcome is announced — never the in-progress state. */}
      <p aria-live="polite" className="sr-only">
        {saveStatus === "saved" ? letter.saveSuccess : ""}
        {saveStatus === "error" ? letter.saveError : ""}
      </p>

      {saveStatus === "error" && (
        <p
          role="alert"
          className="rounded-xl border-2 border-bd-coral bg-white/90 px-3 py-2 text-center text-xs font-semibold text-bd-deep-rose"
        >
          {letter.saveError}
        </p>
      )}
    </div>
  );
}
