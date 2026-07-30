# Birthday Mini Games

A romantic birthday mini-game website built with Next.js (App Router),
TypeScript, Tailwind CSS and Phaser 3.

**Current status: the full platformer journey plus the Checkpoint 1 condition
quiz. The Checkpoint 2 mini-game, the condition conclusion and the final
birthday message are not built yet.**

## Getting started

```bash
npm install
npm run dev      # http://localhost:3000
npm run lint     # ESLint
npm run build    # production build (also type-checks)
npx tsc --noEmit # type-check on its own
```

## What the game does

**Welcome screen.** The Phaser level sits behind a centred welcome card with
eight animated GIF cats around it — five orange, three white. The background
music is prepared and started here — as early as the browser permits — not when
gameplay begins.

**Confirmation.** *Start Game* opens a confirmation dialog. *Yes* starts the
level. *No* playfully dodges the pointer and can never be selected.

**The level.** One long horizontal level, ~7,240px of travel: flat ground, five
holes, four elevated sections, two checkpoint flags and a finish arch. Walk,
jump, fall in a hole, restart, reach the end.

**Checkpoint 1.** Freezes the level and opens the condition quiz — five
questions in Bahasa Indonesia, one at a time. Answers are saved to
`localStorage`, so it never reopens once finished, even after a refresh.

**Checkpoint 2** still shows a placeholder dialog.

Intentionally **not** implemented yet: the condition conclusion (no score,
category, diagnosis or interpretation is produced or shown anywhere), the
Checkpoint 2 mini-game, Catch the Gift, Photo Puzzle, the final full birthday
message, and multiple levels.

## Controls

| Action | Desktop | Mobile |
| --- | --- | --- |
| Walk left | `←` or `A` | on-screen `←` (bottom-left) |
| Walk right | `→` or `D` | on-screen `→` (bottom-left) |
| Jump | `↑`, `W` or `Space` | on-screen `▲` (bottom-right) |

One jump at a time, with a small coyote-time window after leaving a ledge.
Holding the jump key does not repeat. Touch controls only appear on touch
devices.

## Editing the content

Everything editable lives in one file: **`src/config/birthday.ts`**.

| What to change | Where |
| --- | --- |
| Birthday person's name | `PERSON_NAME` (feeds `personName` and `welcomeTitle`) |
| Badge, title, message, button label, hint | `birthdayConfig.*` |
| Confirmation copy, Yes label, rotating No labels | `birthdayConfig.confirm` |
| Checkpoint 1 quiz: questions, options, weights, all Indonesian copy | `birthdayConfig.quiz` |
| Which cat GIF each question shows | `catAnimationPath` on the question |
| Quiz `localStorage` key | `birthdayConfig.quiz.storageKey` |
| Checkpoint 2 placeholder dialog | `birthdayConfig.checkpoint2Placeholder` |
| Game-over copy and the random quips | `birthdayConfig.gameOver` |
| Finish dialog | `birthdayConfig.finish` |
| Move speed, jump velocity, gravity, character size, start x | `birthdayConfig.gameplay` |
| Theme colours | `birthdayTheme` |
| Background music volume | `birthdayConfig.musicVolume` |
| Runtime asset paths | `birthdayAssets` |

Level *geometry* — segment layout, hole widths, step heights, checkpoint and
finish positions, and the sprite measurements taken from the artwork — lives in
**`src/game/level.ts`**, because it is world-space design rather than content.

The palette is mirrored into CSS custom properties by `src/app/layout.tsx` and
exposed as `bd-*` Tailwind colour tokens in `src/app/globals.css`, so editing
`birthdayTheme` is enough for both the React UI and the Phaser canvas.

## Project structure

```
src/
├── app/
│   ├── globals.css      Tailwind tokens, overlay/animation CSS, no-scroll rules
│   ├── layout.tsx       fonts, metadata, palette -> CSS custom properties
│   └── page.tsx         renders <BirthdayGame />
├── components/birthday-game/
│   ├── BirthdayGame.tsx           client entry: phase machine + layer stacking
│   ├── PhaserGame.tsx             owns the single Phaser.Game instance
│   ├── WelcomeCard.tsx            centred start card
│   ├── ConfirmStartDialog.tsx     Yes / evasive No
│   ├── CheckpointQuizDialog.tsx   the Checkpoint 1 condition quiz
│   ├── GameDialog.tsx             shell for checkpoint, game-over and finish
│   ├── AnimatedCatDecorations.tsx eight decorative GIFs + CSS sparkles
│   ├── MusicControl.tsx           mute / unmute toggle
│   └── TouchControls.tsx          on-screen walk and jump buttons
├── config/
│   └── birthday.ts      single source of truth (copy, quiz, palette, tuning)
├── game/
│   ├── bridge.ts        the typed React <-> Phaser contract
│   ├── config.ts        Phaser.Game factory
│   ├── level.ts         level geometry + measured sprite data
│   └── scenes/
│       └── BirthdayLevelScene.ts  the whole playable level
├── hooks/
│   ├── useBackgroundMusic.ts      one reusable audio instance
│   ├── useFocusTrap.ts            keeps Tab inside a dialog
│   ├── useIsTouchDevice.ts
│   └── usePrefersReducedMotion.ts
└── lib/
    └── quizStorage.ts   versioned localStorage schema + validation
```

## How React and Phaser are connected

`src/game/bridge.ts` is the only contract between them.

- **Phaser → React**: the scene calls `bridge.emit()` with a typed
  `GameEvent` (`checkpoint`, `finish`, `death`). React subscribes once and feeds
  those into a reducer whose transitions are guarded by the current phase, so a
  repeated event can never open a dialog twice.
- **React → Phaser**: `bridge.setGameplayActive()` and `bridge.restartLevel()`
  call into a `SceneController` the scene registers when it boots. The bridge
  remembers the last requested state and replays it on attach, because React can
  ask for gameplay before Phaser has finished loading.
- **Held buttons**: the touch controls write into `bridge.virtualInput`, which
  the scene polls each frame and ORs with the keyboard. No event spam.

React owns the welcome card, every dialog, the music and the phase state. Phaser
owns the level, physics, camera, character state and overlap detection. Neither
imports the other's internals.

## How the character states work

The physics box is an invisible rectangle; the artwork is a separate sprite that
is repositioned onto it every frame. That decoupling is what lets the visual swap
textures — different frame sizes, origins and squash effects — without ever
disturbing collision.

Each frame the scene derives one of `idle`, `walking`, `jumping`, `falling` or
`dead` from the body's velocity and floor contact, and only touches the sprite
when that value *changes*, so nothing is recreated per frame and there is no
flicker. `idle`, `jumping`, `falling` and `dead` use the standby image (with a
gentle squash/stretch and tilt in the air, since there is no jump artwork);
`walking` plays the generated walk animation. `flipX` is true only while the last
movement direction was left — both cat textures are drawn facing right, so the
default orientation needs no flip.

## How the GIFs were handled

Phaser cannot animate a GIF: it decodes only the first frame. Both animated
gameplay GIFs were therefore converted to sprite sheets with `ffmpeg` during
development. The originals in `docs/` were not modified.

**`docs/cat-walk.gif` → `public/assets/birthday/generated/cat-walk-sheet.png`**
(1680×440, three 560×440 frames)

- The GIF has an opaque **black** background, so it cannot be shown directly over
  the sky. The background is a clean `#000000` with no near-black fringe pixels,
  so `colorkey` cuts it out perfectly.
- It walks the cat *across* its own canvas, and frames 0–1 and 16–17 are clipped
  by the canvas edge. Of the 14 usable frames there are only **three unique
  poses**, played as a ping-pong `A B C C B A`.
- Each pose was re-cropped so the content is centred horizontally and its feet
  sit on the bottom edge, which turns the travelling animation into an in-place
  cycle. `PLAYER_WALK.sequence` reproduces the original ping-pong order and
  `PLAYER_WALK.fps` its original 100/9 fps timing.

**`docs/flag.gif` → `public/assets/birthday/generated/flag-sheet.png`**
(4260×463, twelve 355×463 frames)

- 299 frames at 50 fps: an unfurling intro followed by a wave that repeats
  exactly every 60 frames. The sheet holds one full wave cycle (source frames
  150–205, every 5th) cropped to the steady-state bounds, so it loops seamlessly
  at the original speed.
- The sprite origin sits on the pole's base, so placing it at the ground line
  plants it on the grass.

`docs/flag.gif` itself is also served and used unmodified as a decorative
`<img>` inside the checkpoint dialogs. `docs/cat-walk.gif` is copied to
`public/` as the provenance of its sheet but is not rendered directly, for the
opaque-background reason above.

## How the music complies with autoplay policies

One `HTMLAudioElement` is created in an effect when the welcome screen mounts —
never during render, so there is no `Audio` on the server and no hydration
mismatch. It is looped, set to the configured volume, and `play()` is attempted
immediately.

`play()` returns a promise that browsers **reject** rather than throw when
autoplay is blocked. On rejection the hook attaches one-shot listeners for
`pointerdown`, `pointermove`, `click`, `touchstart` and `keydown` on `window`;
the first of those that succeeds removes all of them. Attempts are throttled to
one per 400 ms, because `pointermove` fires continuously and is not a
user-activation gesture on its own.

Because the same element lives for the lifetime of the page, confirming the
adventure does not restart the song, and muting sets `muted` rather than pausing,
so the playhead is preserved. The control only renders once playback has actually
started, and the element is paused and released on unmount.

## How the level works

Defined in `src/game/level.ts` as a list of **solid segments**; the gaps
*between* them are the holes, so a hole can never accidentally receive a
collision body.

The level is 7,600 units wide — about 7,240 of travel, roughly 31 seconds of
running before jumps and dialogs. It reads as one journey in three legs rather
than three landmarks placed side by side:

```
START (x 120)
  flat 0..900 · HOLE 120 · flat 1020..1480 · STEP UP 70 (1480..1820)
  flat 1820..2340 · HOLE 130 · flat 2470..3090 + CHECKPOINT 1 QUIZ (x 2700)
                                                        ── 2,580 from start
  HOLE 150 · flat 3240..3660 · STEP UP 80 (3660..3980)
  flat 3980..4460 · HOLE 125 · flat 4585..5005 · STEP UP 70 (5005..5305)
  flat 5305..5925 + CHECKPOINT 2 placeholder (x 5560)
                                                        ── 2,860 from CP1
  HOLE 135 · flat 6060..6560 · STEP UP 70 (6560..6860)
  flat 6860..7600 + FINISH (x 7360)
                                                        ── 1,800 from CP2
```

- **Ground**: one `TileSprite` per segment repeating the slab cut from
  `ground.png`, with `tilePositionX` anchored to world x so neighbouring
  segments at the same height line up. A flat dirt rectangle under each band
  means no amount of zoom-out can reveal sky beneath solid ground. One static
  body per segment, in a single group with one registered collider.
- **Holes**: five, all crossable with margin. Simulated against the configured
  tuning, the jump clears 107 px of height and 184 px of gap; the worst-case
  launch (leading edge exactly at the ledge) still lands 34–64 px onto the far
  side. The four raised sections are cleared with 27–37 px of apex to spare.
- **Checkpoints and finish**: an invisible static rectangle at each, detected
  with `physics.add.overlap`. Whether a zone is live is derived from two
  separate sets — checkpoints used *this run*, and checkpoints whose result is
  saved outside the session — so each fires exactly once however many overlap
  callbacks a frame produces, a restart re-opens only the session ones, and
  clearing saved progress puts Checkpoint 1 back.
- **Game over**: falling past `DEATH_Y` freezes the level and emits `death`.
  *Try Again* resets the player, camera, checkpoints and finish flag in place —
  the scene is never restarted or rebuilt, so no listener, body or audio object
  is ever duplicated, and the music keeps playing.
- **Camera**: follows the player horizontally with a light lerp, clamped to the
  level bounds; vertical position is fixed to the ground line, so jumping never
  moves it. The zoom is derived so a constant slice of the world stays visible,
  which is what keeps jump distances identical on a phone and a desktop. The sky
  is pinned to the camera view, so it can never expose an edge.

## How the Checkpoint 1 quiz works

Reaching the Checkpoint 1 flag emits `{ kind: "checkpoint", index: 0 }`. React
routes index 0 to the quiz instead of a placeholder, moves the phase to `"quiz"`
and opens the dialog; an effect then calls `bridge.setGameplayActive(false)`,
which zeroes horizontal velocity, clears any held jump, removes Phaser's
keyboard capture and pauses the physics world. The player is never moved, so
they stay exactly where the flag caught them and cannot fall behind the dialog.
The scene itself keeps running, so the sky, flags and camera stay live.

Five questions, one at a time, no way back and no way out until all five are
answered — there is no close button, no backdrop click and no Escape handler. A
double-click cannot land two answers: the dialog ignores clicks during a 320 ms
cooldown, the option buttons are `disabled` for that window, and the reducer
rejects any `quiz-answer` whose `questionIndex` is not the one on screen.

*Lanjutkan Perjalanan* moves the phase back to `"playing"`, which resumes
physics and restores the controls. Nothing about the weights, the total, or any
interpretation is displayed at any point.

### The stored schema

Key: `birthday-game-quiz-v1` (from `birthdayConfig.quiz.storageKey`).

```ts
{
  version: 1,
  completed: boolean,
  completedAt: string | null,     // ISO 8601
  answers: {
    mood:      { selectedOption: string, weight: 0 | 1 | 2 | 3 } | null,
    sleep:     { selectedOption: string, weight: 0 | 1 | 2 | 3 } | null,
    nutrition: { selectedOption: string, weight: 0 | 1 | 2 | 3 } | null,
    activity:  { selectedOption: string, weight: 0 | 1 | 2 | 3 } | null,
    preferredGift: string | null, // plain text, no weight
  },
  totalConditionWeight: number,   // sum of the four weights
}
```

The record is written after **every** answer, so closing the tab mid-quiz loses
nothing. `completed` is only set once the flow has reached the end of question
five *and* all five answers are present. Everything stays in the browser — there
is no backend, no network call and no analytics.

### Reading it back

`src/lib/quizStorage.ts` never trusts what it parses. A record from another
schema version, or anything that is not a plain object, is discarded outright.
Otherwise it is rebuilt field by field: each answer must be an object with a
non-empty string and a weight that is literally 0, 1, 2 or 3, or it becomes
`null`. `completed` and `totalConditionWeight` are then **re-derived** rather
than read, so a hand-edited record cannot claim a completion it does not have or
report a total that disagrees with its answers. An unparseable `completedAt`
becomes `null`. Unavailable storage and invalid JSON are caught and treated as
"nothing saved".

On load, a valid **completed** record restores Checkpoint 1 as done: the reducer
seeds `completedCheckpoints` and an effect tells Phaser to keep that trigger
switched off, so walking past the flag does nothing. A valid **partial** record
is kept, Checkpoint 1 stays incomplete, and when the flag is reached the quiz
resumes at the first unanswered question. The quiz never opens on page load — it
only opens from the checkpoint event.

*Reset saved progress* on the welcome card (shown only when something is saved)
clears the key and returns the state to first-run, which also re-arms the
Checkpoint 1 trigger in Phaser.

## How the evasive No button stays in bounds

The button is absolutely positioned inside an **escape field** — a fixed-size box
below the *Yes* button and inside the dialog's padding. Its six slots (a 3×2
grid) are defined relative to that box, with `max(0px, calc(100% - 10rem))`
guards on the right-hand column. Because every position is expressed against a
box that is itself inside the dialog, the button is *structurally* unable to
reach the dialog text, the *Yes* button, the dialog edge or the viewport edge at
any screen size — there is no coordinate maths that could put it outside.

It moves on pointer proximity, on hover, and on `pointerdown` (so a tap can never
resolve into a click), with a 260 ms cooldown so it cannot flicker. It is
`aria-hidden` and `tabIndex={-1}`, keyboard activation is prevented, and if it
somehow receives focus it hands focus back to *Yes* — which is focused when the
dialog opens and is always directly usable. Its labels rotate every second dodge
so they stay readable. Under `prefers-reduced-motion` it still escapes, but only
shuffles within its current row.

## Assets

**`public/assets/birthday/` is the source of truth for everything the browser
loads**, and every browser-facing URL is `/assets/birthday/…` — never `public/`.
`docs/` holds the untouched originals and is never modified or read at runtime;
Next.js only serves files from `public/`.

| Runtime file | Details | Used by |
| --- | --- | --- |
| `bg-sky-noon.jpg` | 3000×2000 JPEG, opaque | Phaser sky |
| `ground.png` | 1920×1080 RGBA PNG | Phaser terrain |
| `cat-orange-standby.png` | 1018×764 RGBA PNG | idle / air poses |
| `cat-walk.gif` | 960×540, 18 frames, opaque background | source of the walk sheet |
| `flag.gif` | 480×480, 299 frames, alpha | checkpoint dialog `<img>` + source of the flag sheet |
| `cat-animation-1.gif` | 320×320, 16 frames | welcome decoration · quiz Q1 (mood) |
| `cat-animation-2.gif` | 480×480, 24 frames | welcome decoration · quiz Q4 (activity) |
| `cat-animation-3.gif` | 512×512, 15 frames | welcome decoration · quiz Q3 (nutrition) |
| `cat-animation-4.gif` | 512×512, 9 frames | welcome decoration · quiz Q5 (gift) |
| `cat-animation-5.gif` | 1500×1500, 3 frames | welcome decoration · quiz Q2 (sleep) |
| `cat-white-1.gif` | 480×367, 20 frames, alpha | welcome decoration (bottom-right) |
| `cat-white-2.gif` | 480×480, 9 frames, alpha | welcome decoration (left, secondary) |
| `cat-white-3.gif` | 480×480, 15 frames, alpha | welcome decoration (right, secondary) |
| `cat-music-background.mp3` | ~13 s loop, 44.1 kHz stereo | background music |

`bg-sky-noon.jpg` is the only file whose name differs from its original
(`docs/bg_sky_noon.jpg`), to match the kebab-case convention of the others.
`docs/bg_sky_night.jpg` and the `baloon-*.gif` files are not used yet and were
left untouched.

### Generated runtime derivatives

Produced with `ffmpeg` from the originals; see *How the GIFs were handled* above.

| Generated file | Built from | Geometry |
| --- | --- | --- |
| `public/assets/birthday/generated/cat-walk-sheet.png` | `docs/cat-walk.gif` frames 2, 3, 4 | 1680×440 · 3 frames of 560×440 |
| `public/assets/birthday/generated/flag-sheet.png` | `docs/flag.gif` frames 150–205 step 5 | 4260×463 · 12 frames of 355×463 |

### The ground tile

`ground.png` is a single floating island on a transparent canvas, not a seamless
tile, so the scene copies one rectangular slab out of its middle
(`x 513, y 284, 1024×512`) into its own canvas texture and repeats *that*. The
slab was measured from the artwork so that:

- both edge columns share the same grass-top row, making the seams invisible;
- every column is opaque well past the slab's bottom edge, so a band can never
  show a hole;
- both dimensions are powers of two — Phaser rescales a non-power-of-two
  TileSprite frame under WebGL, which would have distorted the art.

### Asset-loading fallbacks

- The Phaser canvas is cleared to a sky colour before anything loads, so it is
  never blank or broken.
- Sky image missing → a pink/orange gradient is painted instead.
- Ground image missing → flat grass-coloured bands are drawn instead.
- Standby cat missing → a rounded stand-in is generated with the *same* frame
  geometry, so every scale and origin calculation keeps working.
- Walk sheet missing → walking falls back to the standby pose.
- Flag sheet missing → the flag is skipped; the checkpoint still triggers.
- A decorative GIF that fails to load removes itself.
- If the MP3 is unplayable — or the browser rejects playback — the page keeps
  working and the music control is not shown.
