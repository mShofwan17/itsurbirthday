import { birthdayTheme } from "@/config/birthday";

/** Confetti ribbons and hearts, described once and rendered as plain spans. */
const PARTICLES: readonly {
  readonly left: string;
  readonly delay: string;
  readonly duration: string;
  readonly color: string;
  readonly glyph: string | null;
}[] = [
  { left: "6%", delay: "0s", duration: "3.4s", color: birthdayTheme.deepRose, glyph: null },
  { left: "14%", delay: "0.5s", duration: "4.1s", color: birthdayTheme.warmOrange, glyph: "♥" },
  { left: "23%", delay: "1.1s", duration: "3.7s", color: birthdayTheme.coral, glyph: null },
  { left: "32%", delay: "0.2s", duration: "4.4s", color: birthdayTheme.softPink, glyph: "✦" },
  { left: "41%", delay: "1.6s", duration: "3.2s", color: birthdayTheme.deepOrange, glyph: null },
  { left: "50%", delay: "0.8s", duration: "4.0s", color: birthdayTheme.deepRose, glyph: "♥" },
  { left: "59%", delay: "1.9s", duration: "3.6s", color: birthdayTheme.peach, glyph: null },
  { left: "68%", delay: "0.4s", duration: "4.3s", color: birthdayTheme.coral, glyph: "✦" },
  { left: "77%", delay: "1.3s", duration: "3.3s", color: birthdayTheme.warmOrange, glyph: null },
  { left: "86%", delay: "0.7s", duration: "4.2s", color: birthdayTheme.deepRose, glyph: "♥" },
  { left: "94%", delay: "1.5s", duration: "3.8s", color: birthdayTheme.softPink, glyph: null },
];

/**
 * Lightweight confetti and floating hearts, done entirely in CSS — no canvas and
 * no particle library. The whole layer is hidden under `prefers-reduced-motion`
 * (see globals.css) rather than left frozen mid-air.
 */
export function CelebrationEffects() {
  return (
    <div
      aria-hidden="true"
      className="bd-celebration pointer-events-none absolute inset-0 z-20 overflow-hidden"
    >
      {PARTICLES.map((particle) => (
        <span
          key={particle.left}
          style={{
            left: particle.left,
            animationDelay: particle.delay,
            animationDuration: particle.duration,
            color: particle.color,
            backgroundColor: particle.glyph ? undefined : particle.color,
          }}
          className={
            particle.glyph ? "bd-celebration-heart" : "bd-celebration-ribbon"
          }
        >
          {particle.glyph}
        </span>
      ))}
    </div>
  );
}
