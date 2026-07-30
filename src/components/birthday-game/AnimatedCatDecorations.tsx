/* eslint-disable @next/next/no-img-element -- next/image re-encodes and can
   drop GIF animation frames; a plain <img> is the reliable way to keep these
   decorations animating. */

import { useState } from "react";

import { birthdayAssets } from "@/config/birthday";

type CatDecoration = {
  src: string;
  /** Real pixel size, passed through so the box is reserved before it loads. */
  intrinsicWidth: number;
  intrinsicHeight: number;
  /** Placement and width. See `bd-deco-secondary` in globals.css. */
  className: string;
  animationClass: string;
  animationDelay: string;
};

/**
 * Five orange cats and three white ones, scattered around the edges of the
 * viewport. Positions and sizes are deliberately uneven so the group reads as
 * scattered rather than as a grid, and the middle is left clear: everything
 * here renders *behind* the welcome card and far behind the confirmation
 * dialog, so nothing can cover the title, message, hint or buttons.
 *
 * `bd-deco-secondary` entries drop out on narrow phones and short landscape
 * screens, where the card needs the whole viewport.
 */
const CAT_DECORATIONS: readonly CatDecoration[] = [
  {
    src: birthdayAssets.decorativeCats[0],
    intrinsicWidth: 320,
    intrinsicHeight: 320,
    className:
      "left-[2%] top-[2%] w-[clamp(64px,11vw,158px)] sm:left-[7%] sm:top-[15%]",
    animationClass: "bd-anim-float",
    animationDelay: "0s",
  },
  {
    src: birthdayAssets.decorativeCats[1],
    intrinsicWidth: 480,
    intrinsicHeight: 480,
    // Sits below the top-right corner so it never collides with the music control.
    className:
      "right-[2%] top-[13%] w-[clamp(62px,10vw,144px)] sm:right-[7%] sm:top-[12%]",
    animationClass: "bd-anim-sway",
    animationDelay: "0.7s",
  },
  {
    src: birthdayAssets.decorativeCats[2],
    intrinsicWidth: 512,
    intrinsicHeight: 512,
    className: "bd-deco-secondary right-[13%] top-[42%] w-[clamp(72px,9vw,132px)]",
    animationClass: "bd-anim-bob",
    animationDelay: "1.4s",
  },
  {
    src: birthdayAssets.decorativeCats[3],
    intrinsicWidth: 512,
    intrinsicHeight: 512,
    className:
      "bd-deco-secondary left-[11%] top-[48%] w-[clamp(84px,10.5vw,150px)]",
    animationClass: "bd-anim-float",
    animationDelay: "2.1s",
  },
  {
    src: birthdayAssets.decorativeCats[4],
    intrinsicWidth: 1500,
    intrinsicHeight: 1500,
    className:
      "bottom-[2%] left-[1%] w-[clamp(104px,14vw,200px)] sm:bottom-[3%] sm:left-[3%]",
    animationClass: "bd-anim-breathe",
    animationDelay: "0.4s",
  },
  {
    // Walking white cat — the only wide one (480x367). Balances the sleeping
    // cat in the opposite bottom corner.
    src: birthdayAssets.whiteCats[0],
    intrinsicWidth: 480,
    intrinsicHeight: 367,
    className:
      "bottom-[3%] right-[2%] w-[clamp(84px,13vw,190px)] sm:bottom-[4%] sm:right-[3%]",
    animationClass: "bd-anim-sway",
    animationDelay: "1.7s",
  },
  {
    src: birthdayAssets.whiteCats[1],
    intrinsicWidth: 480,
    intrinsicHeight: 480,
    className: "bd-deco-secondary left-[2%] top-[30%] w-[clamp(70px,9vw,128px)]",
    animationClass: "bd-anim-bob",
    animationDelay: "2.6s",
  },
  {
    src: birthdayAssets.whiteCats[2],
    intrinsicWidth: 480,
    intrinsicHeight: 480,
    className: "bd-deco-secondary right-[4%] top-[58%] w-[clamp(78px,10vw,140px)]",
    animationClass: "bd-anim-float",
    animationDelay: "3.2s",
  },
];

/** Pure-CSS glyphs; dropped on small screens where the card fills the width. */
const SPARKLES: readonly { glyph: string; className: string; delay: string }[] = [
  { glyph: "♥", className: "left-[20%] top-[22%] text-2xl text-bd-coral/70", delay: "0s" },
  { glyph: "✦", className: "right-[21%] top-[30%] text-xl text-bd-warm-orange/75", delay: "1.1s" },
  { glyph: "✦", className: "bottom-[26%] left-[26%] text-lg text-bd-deep-rose/55", delay: "2s" },
  { glyph: "♥", className: "right-[19%] bottom-[32%] text-xl text-bd-soft-pink", delay: "2.8s" },
];

type AnimatedCatDecorationsProps = {
  isLeaving: boolean;
};

export function AnimatedCatDecorations({
  isLeaving,
}: AnimatedCatDecorationsProps) {
  const [failed, setFailed] = useState<ReadonlySet<string>>(() => new Set());

  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 z-20 transition-opacity duration-500 ease-out ${
        isLeaving ? "opacity-0" : "opacity-100"
      }`}
    >
      {CAT_DECORATIONS.filter((cat) => !failed.has(cat.src)).map((cat) => (
        <img
          key={cat.src}
          src={cat.src}
          alt=""
          width={cat.intrinsicWidth}
          height={cat.intrinsicHeight}
          draggable={true}
          // A missing GIF simply drops out instead of leaving a broken icon.
          onError={() =>
            setFailed((current) => new Set(current).add(cat.src))
          }
          style={{ animationDelay: cat.animationDelay }}
          className={`bd-cat-deco ${cat.animationClass} ${cat.className}`}
        />
      ))}

      {SPARKLES.map((sparkle) => (
        <span
          key={`${sparkle.glyph}-${sparkle.delay}`}
          style={{ animationDelay: sparkle.delay }}
          className={`bd-sparkle bd-deco-secondary absolute ${sparkle.className}`}
        >
          {sparkle.glyph}
        </span>
      ))}
    </div>
  );
}
