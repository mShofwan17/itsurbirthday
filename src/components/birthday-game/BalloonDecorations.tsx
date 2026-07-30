/* eslint-disable @next/next/no-img-element -- next/image re-encodes and can drop
   GIF animation frames; the balloons have to stay animated. */

import { useState } from "react";

import { birthdayAssets } from "@/config/birthday";

type BalloonPlacement = {
  /** Position and width. `bd-deco-secondary` ones drop out on small screens. */
  readonly className: string;
  readonly animationClass: string;
  readonly animationDelay: string;
  /** Slight tilt, so the cluster never reads as a rigid grid. */
  readonly rotate: string;
};

/**
 * Five balloons framing the notebook paper: one at each corner plus one tucked
 * behind its upper edge.
 *
 * They are positioned against the letter composition rather than the viewport,
 * so they hug the paper instead of drifting off to the screen edges, and they
 * render *behind* it (`z-10` against the paper's `z-30`). That is what lets them
 * overlap the paper's outer edge while remaining structurally unable to cover
 * the letter text, the gift, or any of the buttons — the buttons sit outside
 * this layer entirely.
 */
const PLACEMENTS: readonly BalloonPlacement[] = [
  {
    // Top-left, overlapping the paper's corner.
    className:
      "-left-[7%] top-[4%] w-[clamp(74px,17vw,196px)] sm:-left-[9%] sm:top-[2%]",
    animationClass: "bd-balloon-drift",
    animationDelay: "0s",
    rotate: "-8deg",
  },
  {
    // Top-right, a little higher for an off-balance cluster.
    className:
      "-right-[6%] -top-[2%] w-[clamp(70px,16vw,182px)] sm:-right-[8%]",
    animationClass: "bd-balloon-sway",
    animationDelay: "0.9s",
    rotate: "7deg",
  },
  {
    // Lower-left.
    className:
      "bd-deco-secondary -left-[8%] bottom-[6%] w-[clamp(66px,15vw,170px)] sm:-left-[10%]",
    animationClass: "bd-balloon-sway",
    animationDelay: "1.8s",
    rotate: "6deg",
  },
  {
    // Lower-right.
    className:
      "bd-deco-secondary -right-[7%] bottom-[3%] w-[clamp(64px,14vw,164px)] sm:-right-[9%]",
    animationClass: "bd-balloon-drift",
    animationDelay: "2.5s",
    rotate: "-6deg",
  },
  {
    // Peeking out from behind the top edge, off-centre.
    className: "left-[34%] -top-[6%] w-[clamp(58px,12vw,140px)]",
    animationClass: "bd-balloon-drift",
    animationDelay: "1.3s",
    rotate: "3deg",
  },
];

export function BalloonDecorations() {
  const [failed, setFailed] = useState<ReadonlySet<string>>(() => new Set());

  return (
    <div
      aria-hidden="true"
      // Animated GIFs overlapping the paper edge would not export cleanly, so
      // the whole layer is skipped when the letter is saved as an image.
      data-export-exclude="true"
      className="pointer-events-none absolute inset-0 z-10"
    >
      {birthdayAssets.balloons.map((balloon, index) => {
        const placement = PLACEMENTS[index];
        if (!placement || failed.has(balloon.src)) {
          return null;
        }

        return (
          <img
            key={balloon.src}
            src={balloon.src}
            alt=""
            width={balloon.width}
            height={balloon.height}
            draggable={false}
            // A balloon that fails to load simply drops out.
            onError={() =>
              setFailed((current) => new Set(current).add(balloon.src))
            }
            style={{
              animationDelay: placement.animationDelay,
              rotate: placement.rotate,
            }}
            className={`bd-balloon ${placement.animationClass} ${placement.className}`}
          />
        );
      })}
    </div>
  );
}
