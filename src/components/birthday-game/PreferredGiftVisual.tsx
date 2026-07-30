/* eslint-disable @next/next/no-img-element -- next/image re-encodes and can drop
   GIF animation frames; the gift has to stay animated. */

import { useState } from "react";

import { birthdayAssets } from "@/config/birthday";

const GIFT_IMAGES: Readonly<
  Record<string, { readonly src: string; readonly width: number; readonly height: number }>
> = birthdayAssets.preferredGiftImages;

type PreferredGiftVisualProps = {
  /** The stored Question 5 answer. Anything unrecognised falls back to a heart. */
  preferredGift: string | null;
};

/**
 * The gift illustration above the letter, chosen purely from the Question 5
 * answer. It is decorative: it never appears in the letter's wording and takes
 * no part in the condition reflection.
 */
export function PreferredGiftVisual({
  preferredGift,
}: PreferredGiftVisualProps) {
  const [failed, setFailed] = useState(false);

  const gift = preferredGift ? GIFT_IMAGES[preferredGift] : undefined;

  // No stored answer, an answer we have no art for, or a broken file: a CSS
  // heart stands in so the letter is never held up.
  if (!gift || failed) {
    return (
      <div
        aria-hidden="true"
        className="bd-gift-frame bd-gift-fallback grid place-items-center"
      >
        <span className="bd-gift-heart" />
      </div>
    );
  }

  return (
    <div aria-hidden="true" className="bd-gift-frame">
      <img
        src={gift.src}
        alt=""
        width={gift.width}
        height={gift.height}
        draggable={false}
        onError={() => setFailed(true)}
        className="bd-gift-image"
      />
    </div>
  );
}
