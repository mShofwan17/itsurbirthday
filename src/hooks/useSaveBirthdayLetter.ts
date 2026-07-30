"use client";

import { useCallback, useRef, useState } from "react";
import type { RefObject } from "react";

import { birthdayConfig } from "@/config/birthday";

/** Applied to the capture node only while rendering; always removed afterwards. */
const EXPORT_CLASS = "bd-exporting";

/** Warm paper tone behind the composition, never the dark page backdrop. */
const EXPORT_BACKGROUND = "#fff7ec";

export type SaveLetterStatus = "idle" | "saving" | "saved" | "error";

export type SaveBirthdayLetter = {
  readonly status: SaveLetterStatus;
  readonly isSaving: boolean;
  readonly save: () => void;
};

const toFileSlug = (value: string): string =>
  value
    .toLowerCase()
    .normalize("NFKD")
    // Anything that is not a letter or digit becomes a single dash.
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "") || "kamu";

/** Two frames is enough for the revealed text and the export class to paint. */
const nextPaint = (): Promise<void> =>
  new Promise((resolve) => {
    requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
  });

type UseSaveBirthdayLetterOptions = {
  /** The gift + paper composition to render. */
  nodeRef: RefObject<HTMLElement | null>;
  /** Called before capture so the typewriter can reveal the rest of the letter. */
  onBeforeCapture?: () => void;
};

/**
 * Renders the notebook composition to a PNG and downloads it.
 *
 * `html-to-image` is imported dynamically so nothing DOM- or canvas-related is
 * touched during SSR. The capture node gets a temporary class that expands the
 * paper to its full content height, drops its shadow and hides focus rings — so
 * the exported image contains the whole letter with no scrollbar, and the class
 * is removed in a `finally` even if rendering throws.
 */
export function useSaveBirthdayLetter({
  nodeRef,
  onBeforeCapture,
}: UseSaveBirthdayLetterOptions): SaveBirthdayLetter {
  const [status, setStatus] = useState<SaveLetterStatus>("idle");
  /** Guards against a second export starting while one is in flight. */
  const busyRef = useRef(false);

  const save = useCallback(() => {
    if (busyRef.current) {
      return;
    }
    const node = nodeRef.current;
    if (!node) {
      return;
    }

    busyRef.current = true;
    setStatus("saving");

    void (async () => {
      let objectUrl: string | null = null;

      try {
        // Finish the letter first: a half-typed export would be worthless.
        onBeforeCapture?.();

        const { toBlob } = await import("html-to-image");

        // Give the handwriting font and the revealed text a chance to settle.
        if (typeof document !== "undefined" && document.fonts) {
          await document.fonts.ready;
        }
        node.classList.add(EXPORT_CLASS);
        await nextPaint();

        let blob: Blob | null;
        try {
          blob = await toBlob(node, {
            pixelRatio: 2,
            backgroundColor: EXPORT_BACKGROUND,
            // Balloons are animated GIFs overlapping the paper edges; leaving
            // them out keeps the exported card clean and predictable.
            filter: (element) =>
              !(
                element instanceof HTMLElement &&
                element.dataset.exportExclude === "true"
              ),
          });
        } finally {
          node.classList.remove(EXPORT_CLASS);
        }

        if (!blob) {
          throw new Error("empty-render");
        }

        objectUrl = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = objectUrl;
        link.download = `${birthdayConfig.finalLetter.saveFileNamePrefix}-${toFileSlug(
          birthdayConfig.personName,
        )}.png`;
        link.click();

        setStatus("saved");
      } catch {
        // A failed export must never take the letter down with it.
        setStatus("error");
      } finally {
        if (objectUrl) {
          URL.revokeObjectURL(objectUrl);
        }
        busyRef.current = false;
      }
    })();
  }, [nodeRef, onBeforeCapture]);

  return { status, isSaving: status === "saving", save };
}
