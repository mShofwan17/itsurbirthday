"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { birthdayConfig } from "@/config/birthday";
import type { PuzzleImageSource } from "@/lib/puzzle";

/** Working resolution of the cropped board image, at the configured 4:3. */
const WORK_WIDTH = 1200;

export type PuzzleImageState =
  | { readonly status: "idle" }
  | { readonly status: "loading" }
  | {
      readonly status: "ready";
      /** Object URL of the cropped 4:3 image every tile shares. */
      readonly url: string;
      readonly source: PuzzleImageSource;
      /** The picked file's name, for custom images only. */
      readonly fileName: string | null;
    }
  | { readonly status: "error"; readonly message: string };

export type PuzzleImageController = {
  readonly state: PuzzleImageState;
  readonly selectDefault: () => void;
  readonly selectFile: (file: File) => void;
  readonly reset: () => void;
};

const loadImageElement = (src: string): Promise<HTMLImageElement> =>
  new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("decode-failed"));
    image.src = src;
  });

/** Centred cover crop to the configured ratio, so nothing is ever stretched. */
const cropToBlob = async (image: HTMLImageElement): Promise<Blob> => {
  const { width: ratioWidth, height: ratioHeight } =
    birthdayConfig.puzzle.aspectRatio;
  const targetWidth = WORK_WIDTH;
  const targetHeight = Math.round((WORK_WIDTH * ratioHeight) / ratioWidth);

  const canvas = document.createElement("canvas");
  canvas.width = targetWidth;
  canvas.height = targetHeight;

  const context = canvas.getContext("2d");
  if (!context) {
    throw new Error("canvas-unavailable");
  }

  if (image.naturalWidth === 0 || image.naturalHeight === 0) {
    throw new Error("decode-failed");
  }

  const scale = Math.max(
    targetWidth / image.naturalWidth,
    targetHeight / image.naturalHeight,
  );
  const drawWidth = image.naturalWidth * scale;
  const drawHeight = image.naturalHeight * scale;

  context.drawImage(
    image,
    (targetWidth - drawWidth) / 2,
    (targetHeight - drawHeight) / 2,
    drawWidth,
    drawHeight,
  );

  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) {
          resolve(blob);
        } else {
          reject(new Error("canvas-unavailable"));
        }
      },
      "image/jpeg",
      0.92,
    );
  });
};

/**
 * Turns either the bundled picture or a file from the device into one cropped
 * object URL that the whole board shares.
 *
 * Everything happens in the tab: the file is decoded through an object URL,
 * drawn to a canvas and re-encoded to a blob. Nothing is read as base64,
 * nothing is persisted and nothing is sent anywhere. Every object URL this hook
 * creates is tracked and revoked — when a new image replaces it, when the
 * caller resets, and when the hook unmounts as the puzzle closes.
 */
export function usePuzzleImage(): PuzzleImageController {
  const [state, setState] = useState<PuzzleImageState>({ status: "idle" });

  /** Live object URLs, so cleanup can never miss one. */
  const objectUrlsRef = useRef<Set<string>>(new Set());
  /** Rising id: only the newest selection is allowed to publish its result. */
  const requestIdRef = useRef(0);

  const trackUrl = useCallback((url: string) => {
    objectUrlsRef.current.add(url);
    return url;
  }, []);

  const releaseUrl = useCallback((url: string) => {
    if (objectUrlsRef.current.delete(url)) {
      URL.revokeObjectURL(url);
    }
  }, []);

  const releaseAll = useCallback(() => {
    for (const url of objectUrlsRef.current) {
      URL.revokeObjectURL(url);
    }
    objectUrlsRef.current.clear();
  }, []);

  useEffect(() => releaseAll, [releaseAll]);

  const prepare = useCallback(
    async (
      sourceUrl: string,
      source: PuzzleImageSource,
      /** The temporary URL used only for decoding, revoked as soon as possible. */
      temporaryUrl: string | null,
      missingMessage: string,
      fileName: string | null,
    ) => {
      const requestId = requestIdRef.current + 1;
      requestIdRef.current = requestId;

      // Replacing the picture releases the one it replaces.
      releaseAll();
      if (temporaryUrl) {
        trackUrl(temporaryUrl);
      }
      setState({ status: "loading" });

      const { errors } = birthdayConfig.puzzle;

      try {
        const image = await loadImageElement(sourceUrl);
        const blob = await cropToBlob(image);

        if (temporaryUrl) {
          releaseUrl(temporaryUrl);
        }

        const url = trackUrl(URL.createObjectURL(blob));

        // A slower earlier selection must not overwrite a newer one.
        if (requestIdRef.current !== requestId) {
          releaseUrl(url);
          return;
        }

        setState({ status: "ready", url, source, fileName });
      } catch (error) {
        if (temporaryUrl) {
          releaseUrl(temporaryUrl);
        }
        if (requestIdRef.current !== requestId) {
          return;
        }

        const reason = error instanceof Error ? error.message : "";
        if (reason === "canvas-unavailable") {
          setState({ status: "error", message: errors.processingFailed });
        } else {
          setState({
            status: "error",
            message: source === "default" ? missingMessage : errors.decodeFailed,
          });
        }
      }
    },
    [releaseAll, releaseUrl, trackUrl],
  );

  const selectDefault = useCallback(() => {
    void prepare(
      birthdayConfig.assets.puzzleDefaultImage,
      "default",
      null,
      birthdayConfig.puzzle.errors.defaultMissing,
      null,
    );
  }, [prepare]);

  const selectFile = useCallback(
    (file: File) => {
      const { errors, maxImageBytes, acceptedImageTypes } =
        birthdayConfig.puzzle;

      // Validate before touching the file, so a bad pick never allocates a URL.
      // Widened to `string[]` for the check: `file.type` is an arbitrary MIME
      // string, not one of the literal types the config array is typed with.
      if (!(acceptedImageTypes as readonly string[]).includes(file.type)) {
        requestIdRef.current += 1;
        releaseAll();
        setState({ status: "error", message: errors.unsupportedType });
        return;
      }
      if (file.size > maxImageBytes) {
        requestIdRef.current += 1;
        releaseAll();
        setState({ status: "error", message: errors.tooLarge });
        return;
      }

      const temporaryUrl = URL.createObjectURL(file);
      void prepare(
        temporaryUrl,
        "custom",
        temporaryUrl,
        errors.decodeFailed,
        file.name,
      );
    },
    [prepare, releaseAll],
  );

  const reset = useCallback(() => {
    requestIdRef.current += 1;
    releaseAll();
    setState({ status: "idle" });
  }, [releaseAll]);

  return { state, selectDefault, selectFile, reset };
}
