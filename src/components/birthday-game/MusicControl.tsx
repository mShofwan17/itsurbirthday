type MusicControlProps = {
  isMuted: boolean;
  onToggle: () => void;
};

/**
 * Only rendered once the music is actually playing, so there is never a dead
 * audio control on screen. State is carried by the icon, the label and
 * `aria-pressed` — never by colour alone. On narrow screens the label collapses
 * to the icon, and `aria-label` keeps the accessible name identical either way.
 */
export function MusicControl({ isMuted, onToggle }: MusicControlProps) {
  const label = isMuted ? "Unmute music" : "Mute music";

  return (
    <button
      type="button"
      onClick={onToggle}
      aria-pressed={isMuted}
      aria-label={label}
      className="bd-shadow-control absolute right-[max(0.75rem,env(safe-area-inset-right))] top-[max(0.75rem,env(safe-area-inset-top))] z-40 inline-flex min-h-12 items-center gap-2 rounded-2xl border-2 border-bd-soft-pink bg-white/85 px-3 text-sm font-bold text-bd-deep-rose backdrop-blur-sm transition duration-200 hover:-translate-y-0.5 hover:bg-white focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-bd-warm-brown active:translate-y-0 sm:px-4"
    >
      <span aria-hidden="true" className="text-base leading-none">
        {isMuted ? "🔇" : "🎵"}
      </span>
      <span className="hidden sm:inline">{label}</span>
    </button>
  );
}
