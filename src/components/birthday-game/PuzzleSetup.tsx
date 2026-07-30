/* eslint-disable @next/next/no-img-element -- the preview renders a blob object
   URL produced in the browser, which next/image cannot optimise. */

import { useRef } from "react";

import { birthdayConfig } from "@/config/birthday";
import type { PuzzleImageState } from "@/hooks/usePuzzleImage";
import type { PuzzleDifficulty } from "@/lib/puzzle";
import { isValidGrid } from "@/lib/puzzle";

const FILE_INPUT_ID = "birthday-puzzle-file";
const PRIVACY_NOTE_ID = "birthday-puzzle-privacy";

type PuzzleSetupProps = {
  difficulty: PuzzleDifficulty | null;
  onSelectDifficulty: (difficulty: PuzzleDifficulty) => void;
  imageState: PuzzleImageState;
  onSelectDefault: () => void;
  onSelectFile: (file: File) => void;
  onStart: () => void;
};

/**
 * Difficulty and picture, chosen before any tile exists. Both must be valid
 * before the board can be built, so the start button stays disabled until a
 * level is picked and an image has finished processing.
 */
export function PuzzleSetup({
  difficulty,
  onSelectDifficulty,
  imageState,
  onSelectDefault,
  onSelectFile,
  onStart,
}: PuzzleSetupProps) {
  const { puzzle } = birthdayConfig;
  const fileInputRef = useRef<HTMLInputElement>(null);

  const imageReady = imageState.status === "ready";
  const defaultSelected = imageReady && imageState.source === "default";
  const customSelected = imageReady && imageState.source === "custom";
  // Both sources still have to finish processing, because the board needs the
  // cropped image before the first tile can be drawn.
  const canStart = difficulty !== null && imageReady;

  return (
    <div className="text-center">
      <fieldset className="mt-4">
        <legend className="w-full text-xs font-bold tracking-wide text-bd-deep-orange">
          {puzzle.difficultyLegend}
        </legend>

        <div className="mt-2 flex flex-wrap justify-center gap-2">
          {puzzle.levelOrder.map((key) => {
            const level = puzzle.levels[key];
            const selected = difficulty === key;
            const playable = isValidGrid(level);

            return (
              <label
                key={key}
                className={`bd-puzzle-choice flex min-h-12 cursor-pointer items-center gap-2 rounded-2xl border-2 px-4 py-2 text-sm font-bold transition duration-200 ${
                  selected
                    ? "border-bd-deep-rose bg-linear-to-r from-bd-soft-pink to-bd-peach text-bd-deep-rose"
                    : "border-bd-soft-pink bg-white/85 text-bd-warm-brown hover:border-bd-coral hover:bg-white"
                } ${playable ? "" : "cursor-not-allowed opacity-50"}`}
              >
                <input
                  type="radio"
                  name="birthday-puzzle-difficulty"
                  value={key}
                  checked={selected}
                  disabled={!playable}
                  onChange={() => onSelectDifficulty(key)}
                  className="sr-only"
                />
                <span
                  aria-hidden="true"
                  className={`grid size-4 place-items-center rounded-full border-2 text-[0.5rem] ${
                    selected
                      ? "border-bd-deep-rose bg-bd-deep-rose text-white"
                      : "border-bd-coral/60"
                  }`}
                >
                  {selected ? "♥" : ""}
                </span>
                {level.label}
                <span className="text-[0.7rem] font-semibold opacity-70">
                  {level.columns}×{level.rows}
                </span>
              </label>
            );
          })}
        </div>
      </fieldset>

      <fieldset className="mt-5">
        <legend className="w-full text-xs font-bold tracking-wide text-bd-deep-orange">
          {puzzle.imageLegend}
        </legend>

        <div className="mt-2 flex flex-wrap justify-center gap-2">
          <button
            type="button"
            onClick={onSelectDefault}
            aria-pressed={imageReady && imageState.source === "default"}
            className={`bd-puzzle-choice min-h-12 rounded-2xl border-2 px-4 text-sm font-bold transition duration-200 focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-bd-warm-brown ${
              imageReady && imageState.source === "default"
                ? "border-bd-deep-rose bg-linear-to-r from-bd-soft-pink to-bd-peach text-bd-deep-rose"
                : "border-bd-soft-pink bg-white/85 text-bd-warm-brown hover:border-bd-coral hover:bg-white"
            }`}
          >
            {puzzle.defaultImageLabel}
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            aria-describedby={PRIVACY_NOTE_ID}
            aria-pressed={imageReady && imageState.source === "custom"}
            className={`bd-puzzle-choice min-h-12 rounded-2xl border-2 px-4 text-sm font-bold transition duration-200 focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-bd-warm-brown ${
              imageReady && imageState.source === "custom"
                ? "border-bd-deep-rose bg-linear-to-r from-bd-soft-pink to-bd-peach text-bd-deep-rose"
                : "border-bd-soft-pink bg-white/85 text-bd-warm-brown hover:border-bd-coral hover:bg-white"
            }`}
          >
            {puzzle.customImageLabel}
          </button>

          {/*
            Hidden rather than visually hidden, so it never becomes an invisible
            tab stop — the button above is the real control.
          */}
          <input
            ref={fileInputRef}
            id={FILE_INPUT_ID}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            className="hidden"
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) {
                onSelectFile(file);
              }
              // Cleared so re-picking the same file after an error still fires.
              event.target.value = "";
            }}
          />
        </div>

        <p
          id={PRIVACY_NOTE_ID}
          className="mt-2 text-[0.72rem] leading-relaxed text-bd-warm-brown/80"
        >
          {puzzle.privacyNote}
        </p>
      </fieldset>

      {/*
        The default picture is kept back as a surprise: choosing it only confirms
        the selection, and the image is first seen as puzzle tiles after
        "Mulai Puzzle". A picture from the device does get a preview, so the
        player can check they picked the right one.
      */}
      {defaultSelected && (
        <p className="mt-4 inline-flex items-center gap-2 rounded-xl border-2 border-bd-deep-rose bg-white/85 px-3 py-2 text-xs font-bold text-bd-deep-rose">
          <span aria-hidden="true">✓</span>
          {puzzle.defaultSelectedLabel}
        </p>
      )}

      {customSelected && (
        <div className="mx-auto mt-4 w-full max-w-[18rem]">
          <div className="bd-puzzle-preview relative overflow-hidden rounded-2xl border-2 border-bd-soft-pink bg-white/60">
            <img
              src={imageState.url}
              alt={puzzle.previewLabel}
              draggable={false}
              className="size-full object-cover"
            />
          </div>
          {imageState.fileName && (
            <p className="mt-1.5 truncate text-[0.7rem] font-semibold text-bd-warm-brown/80">
              {imageState.fileName}
            </p>
          )}
        </div>
      )}

      {imageState.status === "loading" && (
        <p className="mt-4 text-xs font-semibold text-bd-warm-brown/80">
          {puzzle.loadingLabel}
        </p>
      )}

      {/* A failed pick shows no preview at all — only the reason. */}
      {imageState.status === "error" && (
        <p
          role="alert"
          className="mt-3 rounded-xl border-2 border-bd-coral bg-white/85 px-3 py-2 text-xs font-semibold text-bd-deep-rose"
        >
          {imageState.message}
        </p>
      )}

      <button
        type="button"
        onClick={onStart}
        disabled={!canStart}
        className="bd-card-button bd-shadow-button mt-5 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-linear-to-r from-bd-deep-rose to-bd-deep-orange px-7 font-pixel text-[0.62rem] leading-none text-white transition duration-200 hover:-translate-y-0.5 hover:brightness-110 focus-visible:outline-4 focus-visible:outline-offset-[3px] focus-visible:outline-bd-warm-brown active:translate-y-0 active:brightness-95 disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:translate-y-0 disabled:hover:brightness-100 sm:w-auto"
      >
        <span aria-hidden="true">▶</span>
        {puzzle.startLabel}
      </button>
    </div>
  );
}
