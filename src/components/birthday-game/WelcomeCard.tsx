import { birthdayConfig } from "@/config/birthday";

type WelcomeCardProps = {
  isLeaving: boolean;
  onStart: () => void;
  /**
   * Only provided once there is saved progress to throw away, so the control
   * stays hidden on a first visit.
   */
  onResetProgress?: () => void;
};

/** Square corner marks — the cheapest way to read as a retro pixel frame. */
const PIXEL_CORNERS = [
  "left-2 top-2",
  "right-2 top-2",
  "left-2 bottom-2",
  "right-2 bottom-2",
] as const;

export function WelcomeCard({
  isLeaving,
  onStart,
  onResetProgress,
}: WelcomeCardProps) {
  return (
    <section
      aria-labelledby="birthday-welcome-title"
      className={`pointer-events-auto max-h-full w-full max-w-[34rem] overflow-y-auto transition-all duration-500 ease-out ${
        isLeaving
          ? "-translate-y-4 scale-95 opacity-0"
          : "translate-y-0 scale-100 opacity-100"
      }`}
    >
      {/* Gradient hairline border: pink into peach, the page's core palette. */}
      <div className="bd-shadow-card rounded-[2rem] bg-linear-to-br from-bd-soft-pink via-white/80 to-bd-peach p-[3px]">
        <div className="bd-card bd-pixel-frame relative rounded-[calc(2rem-3px)] bg-white/82 px-6 py-8 text-center backdrop-blur-md sm:px-10 sm:py-10">
          {PIXEL_CORNERS.map((corner) => (
            <span
              key={corner}
              aria-hidden="true"
              className={`absolute size-2 bg-bd-deep-rose/70 ${corner}`}
            />
          ))}

          <p className="bd-card-badge inline-flex items-center gap-2 rounded-full border-2 border-bd-soft-pink bg-white/75 px-4 py-2 font-pixel text-[0.58rem] leading-none text-bd-deep-rose">
            <span aria-hidden="true">♥</span>
            {birthdayConfig.welcomeBadge}
          </p>

          <h1
            id="birthday-welcome-title"
            className="bd-card-title mt-5 bg-linear-to-r from-bd-deep-rose to-bd-deep-orange bg-clip-text font-display text-4xl font-extrabold tracking-tight text-transparent sm:text-5xl"
          >
            {birthdayConfig.welcomeTitle}
          </h1>

          <p className="bd-card-message mx-auto mt-4 max-w-[30rem] text-[0.95rem] leading-relaxed text-bd-warm-brown sm:text-base">
            {birthdayConfig.welcomeMessage}
          </p>

          <button
            type="button"
            onClick={onStart}
            disabled={isLeaving}
            aria-describedby="birthday-welcome-hint"
            className="bd-card-button bd-shadow-button mt-7 inline-flex min-h-14 w-full items-center justify-center gap-3 rounded-2xl bg-linear-to-r from-bd-deep-rose to-bd-deep-orange px-8 font-pixel text-[0.7rem] leading-none text-white transition duration-200 hover:-translate-y-0.5 hover:brightness-110 focus-visible:outline-4 focus-visible:outline-offset-[3px] focus-visible:outline-bd-warm-brown active:translate-y-0 active:brightness-95 disabled:cursor-default sm:w-auto"
          >
            <span aria-hidden="true">▶</span>
            {birthdayConfig.startButtonLabel}
          </button>

          <p
            id="birthday-welcome-hint"
            className="bd-card-hint mt-4 flex items-center justify-center gap-2 text-xs text-bd-warm-brown/85"
          >
            <span aria-hidden="true">🎧</span>
            {birthdayConfig.hintText}
          </p>

          {onResetProgress && (
            <button
              type="button"
              onClick={onResetProgress}
              className="mt-3 rounded-lg px-2 py-1 text-[0.7rem] font-semibold text-bd-warm-brown/70 underline decoration-bd-coral/60 decoration-2 underline-offset-2 transition hover:text-bd-deep-rose focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-bd-warm-brown"
            >
              Reset saved progress
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
