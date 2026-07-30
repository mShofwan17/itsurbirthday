/**
 * Single source of truth for everything about this birthday build:
 * the editable copy, the pink/orange palette, the gameplay tuning and the
 * runtime asset paths. Nothing birthday-specific should be hardcoded
 * anywhere else in the app.
 *
 * Level *geometry* (segment layout, sprite measurements) lives in
 * `src/game/level.ts`, which is world-space design rather than content.
 */

/** Change this one value to re-target the whole page at a different person. */
const PERSON_NAME = "Nabila Nur Amalia";

/**
 * The five orange cat GIFs, named so the welcome decorations and the quiz can
 * each pick the one they want without repeating the URL.
 */
const CAT_ANIMATION = {
  one: "/assets/birthday/cat-animation-1.gif",
  two: "/assets/birthday/cat-animation-2.gif",
  three: "/assets/birthday/cat-animation-3.gif",
  four: "/assets/birthday/cat-animation-4.gif",
  five: "/assets/birthday/cat-animation-5.gif",
} as const;

/**
 * Runtime paths, all served from `public/assets/birthday/` — the source of
 * truth for anything the browser loads. `docs/` holds the untouched originals
 * and is never read at runtime; Next.js only serves files from `public/`.
 */
export const birthdayAssets = {
  /**
   * The two skies, verified against `public/assets/birthday/`. The filenames are
   * deliberately inconsistent (kebab-case day, snake_case night) because that is
   * exactly how they exist on disk — neither is renamed or duplicated.
   *
   * day:   bg-sky-noon.jpg  — 3000x2000
   * night: bg_sky_night.jpg — 5500x3143
   */
  skyBackgrounds: {
    day: "/assets/birthday/bg-sky-noon.jpg",
    night: "/assets/birthday/bg_sky_night.jpg",
  },
  /** 1920x1080 RGBA PNG, one island on a transparent canvas. */
  ground: "/assets/birthday/ground.png",
  /** 1018x764 RGBA PNG, pixel cat facing right. */
  playerStandby: "/assets/birthday/cat-orange-standby.png",
  /** Square animated GIFs, rendered as HTML <img> on the welcome screen. */
  decorativeCats: [
    CAT_ANIMATION.one,
    CAT_ANIMATION.two,
    CAT_ANIMATION.three,
    CAT_ANIMATION.four,
    CAT_ANIMATION.five,
  ],
  /**
   * The white cats, also welcome-screen decorations.
   * `cat-white-1.gif` is 480x367; the other two are 480x480.
   */
  whiteCats: [
    "/assets/birthday/cat-white-1.gif",
    "/assets/birthday/cat-white-2.gif",
    "/assets/birthday/cat-white-3.gif",
  ],
  /** 480x480 animated GIF with alpha, used as an HTML <img>. */
  flagGif: "/assets/birthday/flag.gif",
  /** 1179x1388 JPEG — the ready-made picture for the Checkpoint 2 puzzle. */
  puzzleDefaultImage: "/assets/birthday/puzzle-default.jpeg",
  /**
   * Gift visuals for the final letter, keyed by the exact Question 5 answer text
   * that gets stored. Intrinsic sizes are carried alongside so the header box is
   * reserved before the GIF arrives. An answer with no entry here falls back to
   * a CSS heart.
   */
  preferredGiftImages: {
    Bunga: { src: "/assets/birthday/flower.gif", width: 325, height: 480 },
    Cokelat: { src: "/assets/birthday/coklat.gif", width: 480, height: 480 },
    "Obat-obatan": { src: "/assets/birthday/heart.gif", width: 480, height: 293 },
  },
  /** Decorative balloons around the final notebook letter. */
  balloons: [
    { src: "/assets/birthday/baloon-1.gif", width: 480, height: 320 },
    { src: "/assets/birthday/baloon-2.gif", width: 480, height: 384 },
    { src: "/assets/birthday/baloon-3.gif", width: 303, height: 480 },
    { src: "/assets/birthday/baloon-4.gif", width: 270, height: 480 },
    { src: "/assets/birthday/baloon-5-single.gif", width: 480, height: 480 },
  ],
  /**
   * Sprite sheets generated from `cat-walk.gif` and `flag.gif`. Phaser cannot
   * animate a GIF, so the frames were extracted during development — see
   * `src/game/level.ts` for the frame geometry and the README for how they were
   * produced.
   */
  playerWalkSheet: "/assets/birthday/generated/cat-walk-sheet.png",
  flagSheet: "/assets/birthday/generated/flag-sheet.png",

  /**
   * 480x480 GIF, artwork filling most of the frame. Phaser has no built-in
   * animated-GIF playback, so this loads as a single still frame — motion
   * across the screen is what reads as "flying", the same trade-off the ground
   * and standby art already make.
   *
   * Its measured content bounds live in `BAT_ART` (`src/game/level.ts`), which
   * is what every bat size and lane is positioned against — so swapping this
   * path for a differently-padded image means re-measuring that too.
   */
  batFly: "/assets/birthday/bat.gif",

  /**
   * The four audio files behind `useBirthdayAudio`. All verified present under
   * `public/assets/birthday/` as `.mp3`.
   */
  /** ~13 s loop, 44.1 kHz stereo. Idle welcome screen only. */
  idleMusic: "/assets/birthday/cat-music-background.mp3",
  /** ~4 min loop. The whole platformer session. */
  gameplayMusic: "/assets/birthday/ngcmlfy.mp3",
  /** ~5.5 s one-shot. Falling into a hole, or any enemy collision. */
  failureSound: "/assets/birthday/failure.mp3",
  /** ~5.1 s one-shot. Reaching the finish line. */
  finishSound: "/assets/birthday/finish.mp3",
  /** One-shot. The timing-ring wall crashing into the three ambush bats. */
  bossCrashSound: "/assets/birthday/boom.mp3",
} as const;

/**
 * The romantic pink/orange palette.
 *
 * The first group is mirrored into CSS custom properties by `layout.tsx` and
 * consumed through the `bd-*` Tailwind color tokens declared in `globals.css`.
 * The rest is only used by Phaser, on the canvas.
 */
export const birthdayTheme = {
  softPink: "#ffc2d8",
  peach: "#ffd9b8",
  coral: "#ff8a7a",
  warmOrange: "#f97316",
  cream: "#fff6ec",
  /** Deep enough to stay readable as text and behind white button labels. */
  deepRose: "#c2255c",
  /** Deep enough to stay readable behind white button labels. */
  deepOrange: "#c2410c",
  warmBrown: "#6b4034",
  skyFallbackTop: "#7fd6e8",
  skyFallbackBottom: "#ffe6cf",
  groundFallbackGrass: "#6f9c45",
  groundFallbackDirt: "#4f3325",
} as const;

/**
 * Night overrides for the eight colours that reach the UI through the `bd-*`
 * tokens. Deeper rose and plum with a warm orange kept for contrast, so buttons
 * and text stay legible against a moonlit sky.
 *
 * Only these eight are switched — the notebook paper is a fixed warm white in
 * both modes, and Phaser's canvas fallbacks are unaffected.
 */
export const birthdayNightTheme = {
  softPink: "#e5a8c8",
  peach: "#d9a58f",
  coral: "#e0708a",
  warmOrange: "#f08a3c",
  /** Surfaces stay pale enough to read dark text on. */
  cream: "#fdf1e7",
  deepRose: "#8e1f4d",
  deepOrange: "#9c3410",
  /** Deeper than day so text on pale surfaces keeps its contrast at night. */
  warmBrown: "#3f2436",
} as const;

/** The subset of the palette that day and night both define. */
export type BirthdayUiPalette = {
  readonly [K in keyof typeof birthdayNightTheme]: string;
};

export type DialogCopy = {
  readonly title: string;
  readonly message: string;
  readonly buttonLabel: string;
};

/**
 * Internal severity weight for the Checkpoint 1 questions.
 * 0 = kondisi baik · 1 = sedikit terganggu · 2 = cukup terganggu ·
 * 3 = sangat terganggu. Never shown to the player.
 */
export type ConditionWeight = 0 | 1 | 2 | 3;

export type ConditionMetricKey = "mood" | "sleep" | "nutrition" | "activity";

export type ConditionQuizOption = {
  readonly text: string;
  readonly weight: ConditionWeight;
};

export type GiftQuizOption = {
  readonly text: string;
};

export type ConditionQuizQuestion = {
  readonly id: string;
  readonly type: "condition";
  readonly metricKey: ConditionMetricKey;
  readonly question: string;
  readonly catAnimationPath: string;
  readonly options: readonly ConditionQuizOption[];
};

export type GiftQuizQuestion = {
  readonly id: string;
  readonly type: "gift";
  readonly metricKey: "preferredGift";
  readonly question: string;
  readonly catAnimationPath: string;
  readonly options: readonly GiftQuizOption[];
};

export type BirthdayQuizQuestion = ConditionQuizQuestion | GiftQuizQuestion;

/**
 * The Checkpoint 1 quiz: four condition questions plus one gift question.
 *
 * The weights exist only to be summed and stored — no total, category or
 * interpretation is shown anywhere in this phase.
 */
const QUIZ_QUESTIONS: readonly BirthdayQuizQuestion[] = [
  {
    id: "q1-mood",
    type: "condition",
    metricKey: "mood",
    question: "Akhir-akhir ini, bagaimana keadaanmu?",
    catAnimationPath: CAT_ANIMATION.one,
    options: [
      { text: "Sangat baik, semuanya terasa cukup ringan.", weight: 0 },
      { text: "Cukup baik, hanya sedikit lelah.", weight: 1 },
      { text: "Sedang banyak pikiran, tetapi masih bisa dijalani.", weight: 2 },
      {
        text: "Sejujurnya, akhir-akhir ini aku sedang tidak baik-baik saja.",
        weight: 3,
      },
    ],
  },
  {
    id: "q2-sleep",
    type: "condition",
    metricKey: "sleep",
    question: "Bagaimana pola tidurmu akhir-akhir ini?",
    catAnimationPath: CAT_ANIMATION.five,
    options: [
      {
        text: "Tidurku cukup dan biasanya bangun dalam keadaan segar.",
        weight: 0,
      },
      {
        text: "Aku tidur agak malam, tetapi masih mendapatkan istirahat yang cukup.",
        weight: 1,
      },
      {
        text: "Aku sering tidur sangat larut atau kesulitan untuk tidur.",
        weight: 2,
      },
      {
        text: "Pola tidurku sedang berantakan dan aku tetap merasa lelah ketika bangun.",
        weight: 3,
      },
    ],
  },
  {
    id: "q3-nutrition",
    type: "condition",
    metricKey: "nutrition",
    question: "Bagaimana keadaan makan dan energimu akhir-akhir ini?",
    catAnimationPath: CAT_ANIMATION.three,
    options: [
      {
        text: "Aku makan dengan teratur dan memiliki energi yang cukup.",
        weight: 0,
      },
      {
        text: "Aku terkadang terlambat makan, tetapi sejauh ini masih baik-baik saja.",
        weight: 1,
      },
      { text: "Nafsu makanku menurun atau aku sering lupa makan.", weight: 2 },
      {
        text: "Aku sering merasa lemas dan pola makanku sangat tidak teratur.",
        weight: 3,
      },
    ],
  },
  {
    id: "q4-activity",
    type: "condition",
    metricKey: "activity",
    question: "Bagaimana keadaan pekerjaan atau aktivitasmu akhir-akhir ini?",
    catAnimationPath: CAT_ANIMATION.two,
    options: [
      { text: "Semuanya berjalan lancar dan masih bisa aku nikmati.", weight: 0 },
      { text: "Cukup sibuk, tetapi masih bisa dikendalikan.", weight: 1 },
      { text: "Cukup berat dan sering membuatku merasa lelah.", weight: 2 },
      {
        text: "Saat ini semuanya terasa sangat berat dan aku ingin beristirahat dari banyak hal.",
        weight: 3,
      },
    ],
  },
  {
    id: "q5-gift",
    type: "gift",
    metricKey: "preferredGift",
    question: "Hadiah apa yang paling kamu sukai?",
    catAnimationPath: CAT_ANIMATION.four,
    options: [{ text: "Bunga" }, { text: "Cokelat" }, { text: "Obat-obatan" }],
  },
];

export const birthdayConfig = {
  personName: PERSON_NAME,
  welcomeBadge: "Birthday Adventure",
  welcomeTitle: `Happy Birthday, ${PERSON_NAME}!`,
  welcomeMessage:
    "A little adventure has been prepared especially for you. Complete the journey and discover a surprise waiting at the end.",
  startButtonLabel: "Start Game",
  hintText: "Use headphones for the best experience.",
  startedStatusText: "Walk right and jump — two checkpoints before the finish",

  /**
   * Every level and fade duration `useBirthdayAudio` uses. Background tracks
   * stay well under the two one-shot effects, and the duck level is how quiet
   * the gameplay loop goes — not silent — while the failure sound plays.
   */
  audio: {
    idleMusicVolume: 0.2,
    gameplayMusicVolume: 0.15,
    /** Gameplay music during the failure sting: quiet, never fully silent. */
    gameplayDuckVolume: 0.06,
    failureVolume: 0.5,
    finishVolume: 0.45,
    /** The timing-ring success boom — a short, punchy one-shot. */
    bossCrashVolume: 0.55,
    /** Within the suggested 250–600 ms range for every fade below. */
    fadeMs: 350,
  },

  /** The playful gate in front of the level. "No" can never be selected. */
  confirm: {
    title: "Ready when you are",
    message: "Are you sure you want to start this birthday adventure?",
    yesLabel: "Yes",
    /** Rotated as the button dodges, slowly enough to stay readable. */
    noLabels: [
      "No",
      "Are you sure?",
      "Nice try",
      "You cannot escape",
      "Just press Yes",
    ],
  },

  /**
   * The controls overlay shown once, right after "Yes", before the character
   * can move. Keyboard rows are always shown; the touch rows are added only on
   * a touch device — see `ControlsTutorialDialog`.
   */
  controlsTutorial: {
    title: "Cara Bermain",
    keyboardLegend: "Kontrol keyboard",
    keyboardControls: [
      { keys: ["←", "A"], label: "Bergerak ke kiri" },
      { keys: ["→", "D"], label: "Bergerak ke kanan" },
      { keys: ["↑", "W", "Space"], label: "Melompat" },
      { keys: ["↓", "S"], label: "Merunduk" },
    ],
    touchLegend: "Kontrol sentuh",
    touchControls: [
      { glyph: "←", label: "Bergerak ke kiri" },
      { glyph: "→", label: "Bergerak ke kanan" },
      { glyph: "▲", label: "Melompat" },
      { glyph: "▼", label: "Merunduk" },
    ],
    supportingText:
      "Arahkan si kucing sampai ke garis finish dan selesaikan tantangan di setiap checkpoint.",
    startLabel: "Mulai Petualangan",
  },

  /**
   * The Checkpoint 2 sliding photo puzzle. All player-facing text is Bahasa
   * Indonesia; the copy lives here so no component hardcodes a label.
   */
  puzzle: {
    storageKey: "birthday-game-puzzle-v1",
    title: "Puzzle Kenangan",
    message: "Pilih tingkat kesulitan dan gambar yang ingin kamu susun.",

    difficultyLegend: "Tingkat kesulitan",
    imageLegend: "Gambar puzzle",
    defaultImageLabel: "Gunakan Gambar Default",
    customImageLabel: "Pilih Gambar Sendiri",
    privacyNote:
      "Gambar hanya diproses di perangkatmu dan tidak akan diunggah.",
    previewLabel: "Pratinjau gambar",
    loadingLabel: "Menyiapkan gambar...",
    /** Shown instead of a preview, so the default picture stays a surprise. */
    defaultSelectedLabel: "Gambar default dipilih",

    startLabel: "Mulai Puzzle",
    shuffleLabel: "Acak Ulang",
    resetLabel: "Ulangi",
    changeImageLabel: "Ganti Gambar",
    changeLevelLabel: "Ganti Level",

    movesLabel: "Langkah",
    timeLabel: "Waktu",
    solvedAnnouncement: "Puzzle berhasil disusun!",
    /** Screen-reader wording for each tile and whether it can slide. */
    tileLabel: "Kotak",
    tileMovable: "bisa digeser",
    tileLocked: "tidak bisa digeser",

    completionTitle: "Puzzle Berhasil Disusun! 💗",
    completionMessage:
      "Kamu berhasil menyusun kenangan ini. Garis akhir sudah semakin dekat.",
    continueLabel: "Lanjutkan ke Garis Finish",

    errors: {
      unsupportedType: "Format gambar belum didukung.",
      tooLarge: "Ukuran gambar terlalu besar. Pilih gambar di bawah 10 MB.",
      decodeFailed: "Gambar tidak dapat dibuka. Silakan pilih gambar lain.",
      processingFailed:
        "Gambar tidak dapat diproses di perangkat ini. Coba gambar lain.",
      defaultMissing:
        "Gambar default tidak dapat dimuat. Coba pilih gambarmu sendiri.",
      badConfiguration:
        "Tingkat kesulitan ini belum dapat dimainkan. Pilih tingkat lain.",
    },

    /**
     * Shown once per new puzzle session — after difficulty and image are chosen,
     * before the shuffled board becomes interactive. Not shown again for Acak
     * Ulang or Ulangi within the same session, only when a fresh one starts.
     */
    tutorial: {
      title: "Cara Bermain Puzzle",
      instruction:
        "Klik atau sentuh potongan puzzle yang berada tepat di sebelah kotak kosong untuk menggesernya.",
      note: "Potongan hanya bisa bergerak ke atas, bawah, kiri, atau kanan. Gerakan diagonal tidak bisa dilakukan.",
      startLabel: "Mulai Puzzle",
    },

    /**
     * Total positions per level — one of them is always the empty space, so the
     * tile counts are 3, 8 and 15. `columns * rows` must equal
     * `totalPositions`; `isValidGrid` in `src/lib/puzzle.ts` enforces it.
     *
     * `shuffleMoves` is how many legal moves the shuffle walks from the solved
     * board, which is what keeps every arrangement solvable.
     */
    levels: {
      easy: {
        label: "Mudah",
        columns: 2,
        rows: 2,
        totalPositions: 4,
        shuffleMoves: 40,
      },
      medium: {
        label: "Sedang",
        columns: 3,
        rows: 3,
        totalPositions: 9,
        shuffleMoves: 90,
      },
      hard: {
        label: "Sulit",
        columns: 4,
        rows: 4,
        totalPositions: 16,
        shuffleMoves: 150,
      },
    },
    /** Display order on the setup screen. */
    levelOrder: ["easy", "medium", "hard"],
    /** Largest accepted custom image, in bytes. */
    maxImageBytes: 10 * 1024 * 1024,
    acceptedImageTypes: ["image/png", "image/jpeg", "image/jpg", "image/webp"],
    /**
     * Every board is cropped to this ratio so tiles keep sensible proportions at
     * all three grid shapes, and so the board layout never depends on the photo.
     */
    aspectRatio: { width: 4, height: 3 },
  },

  /**
   * The Checkpoint 1 quiz. All player-facing text is Bahasa Indonesia; the copy
   * lives here so no component hardcodes a question.
   */
  quiz: {
    storageKey: "birthday-game-quiz-v1",
    title: "Sebelum melanjutkan perjalanan...",
    supportingText:
      "Jawab dengan jujur, ya. Tidak ada jawaban benar atau salah.",
    progressLabel: (current: number, total: number) =>
      `Pertanyaan ${current} dari ${total}`,
    completionTitle: "Terima kasih sudah menjawab dengan jujur 💗",
    completionMessage:
      "Jawabanmu sudah tersimpan dengan aman. Sekarang, mari kita lanjutkan petualangannya.",
    continueLabel: "Lanjutkan Perjalanan",
    questions: QUIZ_QUESTIONS,
  },

  gameOver: {
    title: "Oops, the birthday cat fell!",
    message: "Even the cutest adventurers sometimes miss a jump.",
    buttonLabel: "Try Again",
    /** One is picked at random for a little extra warmth. */
    quips: [
      "The hole was there the whole time, apparently.",
      "That was a practice run. Obviously.",
      "Nine lives means eight more tries.",
      "Gravity: still undefeated.",
      "The cat meant to do that.",
    ],
  },

  /**
   * The final birthday letter, shown once the finish line is reached. All
   * player-facing text is Bahasa Indonesia and lives here so no component
   * hardcodes a sentence.
   */
  finalLetter: {
    /** The short celebration shown before the paper appears. */
    introTitle: "Perjalanan Selesai! 🎉",
    introMessage:
      "Kamu berhasil melewati semua tantangan dan akhirnya sampai di garis akhir.",
    introButtonLabel: "Buka Pesan untukmu",
    /**
     * Shown while the finish song is still playing, with the open button greyed
     * out — so a disabled button always explains itself rather than just looking
     * broken.
     */
    introWaitingHint: "Dengarkan lagunya sampai selesai dulu, ya...",

    /** Accessible name for the letter dialog. */
    dialogLabel: "Pesan ulang tahun",
    paperAriaLabel: "Surat ulang tahun di atas kertas bergaris",

    heading: `Selamat ulang tahun, ${PERSON_NAME} 💗`,
    opening:
      "Terima kasih sudah menyelesaikan perjalanan kecil ini sampai ke garis akhir. Game ini dibuat bukan hanya untuk merayakan hari ulang tahunmu, tetapi juga untuk mengingatkan bahwa keadaanmu, perasaanmu, dan kebahagiaanmu itu penting.",
    birthdayWish:
      "Di umurmu yang baru ini, semoga kamu selalu diberi kesehatan, kebahagiaan, ketenangan, dan keberanian untuk menjalani semua hal yang sedang kamu perjuangkan.",
    supportiveClosing:
      "Kamu tidak harus selalu kuat setiap saat. Semoga kamu selalu punya tempat untuk beristirahat, bercerita, tertawa, dan menjadi dirimu sendiri.",
    finalClosing: `Happy birthday, ${PERSON_NAME}. Semoga tahun ini jauh lebih baik dan jauh lebih lembut kepadamu. 💗`,

    /** Used when the saved answers cannot be read or are incomplete. */
    missingData:
      "Aku belum bisa membaca seluruh jawabanmu, tetapi ada satu hal yang tetap ingin kusampaikan: semoga kamu selalu punya cukup waktu untuk beristirahat, menikmati hidup, dan merasa ditemani.",

    skipTypingLabel: "Tampilkan Sekaligus",

    /**
     * Two final actions only. "Mainkan Lagi" now wipes every saved answer and
     * returns to the welcome screen, so a separate reset button would do exactly
     * the same thing and has been removed.
     */
    saveLabel: "Simpan Pesan",
    savingLabel: "Menyimpan...",
    saveAccessibleLabel: "Simpan pesan ulang tahun sebagai gambar",
    saveSuccess: "Pesan berhasil disimpan sebagai gambar.",
    saveError: "Maaf, pesan gagal disimpan. Silakan coba lagi.",
    /** Becomes `pesan-ulang-tahun-<nama>.png`. */
    saveFileNamePrefix: "pesan-ulang-tahun",
    replayLabel: "Mainkan Lagi",
    replayHint: "Mulai ulang dari awal — semua jawaban akan dihapus.",

    /**
     * Typing pace. The tick interval stays in a readable range while a couple of
     * characters land per tick, so a ~1,200-character letter finishes in roughly
     * fifteen seconds instead of forty — and the skip button is available the
     * whole time.
     */
    typing: { tickMs: 28, charactersPerTick: 2 },

    /** One paragraph per weight bucket. No score or category name is shown. */
    conditions: {
      "relatively-well":
        "Dari jawabanmu, kelihatannya keadaanmu akhir-akhir ini cukup baik dan masih cukup seimbang. Mungkin tetap ada sedikit rasa lelah di sela-sela kesibukanmu, tetapi sejauh ini kamu masih bisa menjalani hari-harimu dengan cukup baik.",
      "slightly-tired":
        "Dari jawabanmu, sepertinya akhir-akhir ini ada beberapa hal yang cukup menguras energimu. Kamu mungkin masih bisa menjalani semuanya seperti biasa, tetapi tubuh dan pikiranmu mulai meminta sedikit lebih banyak waktu untuk beristirahat.",
      "quite-burdened":
        "Dari jawabanmu, kelihatannya kamu sedang melewati hari-hari yang cukup berat. Beberapa bagian dari rutinitasmu mulai ikut terpengaruh, dan mungkin selama ini kamu terus berjalan meskipun sebenarnya sudah cukup lelah.",
      "needs-support":
        "Dari jawabanmu, sepertinya bukan hanya satu hal yang sedang terasa berat. Pikiran, istirahat, energi, atau aktivitasmu mungkin sama-sama sedang membutuhkan lebih banyak ruang dan perhatian.",
    },

    /**
     * A reflection plus one gentle suggestion per resolved insight — at most two
     * paragraphs in the letter. `highlight: null` means only the suggestion is
     * added.
     */
    insights: {
      "all-elevated": {
        highlight:
          "Sepertinya perasaan, istirahat, energi, dan aktivitasmu sama-sama sedang membutuhkan perhatian. Kamu tidak harus menyelesaikan semuanya sekaligus, dan kamu juga tidak harus melewati semuanya sendirian.",
        suggestion:
          "Cobalah mulai dari hal yang paling kecil: beristirahat, makan sesuatu, minum cukup air, atau berbicara dengan seseorang yang kamu percaya.",
      },
      "mood-only": {
        highlight:
          "Meskipun rutinitasmu mungkin masih terlihat berjalan seperti biasa, secara perasaan sepertinya ada sesuatu yang jauh lebih berat.",
        suggestion:
          "Kamu tidak harus langsung menceritakan semuanya, tetapi semoga kamu tahu bahwa ada ruang untuk bercerita ketika kamu siap.",
      },
      "body-only": {
        highlight:
          "Secara perasaan kamu mungkin masih cukup kuat, tetapi tubuhmu tampaknya mulai kelelahan.",
        suggestion:
          "Jangan menunggu sampai semangatmu ikut menurun sebelum memberi tubuhmu kesempatan untuk beristirahat.",
      },
      "mood-and-sleep": {
        highlight:
          "Banyak pikiran mungkin mulai memengaruhi waktu istirahatmu, atau kurang tidur membuat semuanya terasa semakin berat.",
        suggestion:
          "Semoga kamu segera menemukan ruang untuk menenangkan pikiran dan tidur dengan lebih tenang.",
      },
      "mood-and-activity": {
        highlight:
          "Pekerjaan atau aktivitas harian tampaknya mulai memengaruhi perasaanmu. Mungkin selama ini kamu terus berjalan karena merasa harus.",
        suggestion:
          "Tidak semua hal harus selesai hari ini. Beristirahat bukan berarti kamu gagal atau menyerah.",
      },
      "sleep-and-nutrition": {
        highlight:
          "Tubuhmu tampaknya belum mendapatkan pemulihan yang cukup. Tidur dan makanmu sama-sama mulai terganggu.",
        suggestion:
          "Jangan menunggu sampai benar-benar kehilangan tenaga sebelum mulai memberikan waktu kepada tubuhmu untuk pulih.",
      },
      "mood-highest": {
        highlight:
          "Di antara semuanya, perasaanmu sepertinya yang paling terasa berat akhir-akhir ini.",
        suggestion:
          "Semoga kamu punya waktu tenang untuk dirimu sendiri, dan seseorang yang mau mendengarkan ketika kamu ingin bercerita.",
      },
      "sleep-highest": {
        highlight:
          "Di antara semuanya, waktu istirahatmu sepertinya yang paling terganggu akhir-akhir ini.",
        suggestion:
          "Semoga malam-malammu segera terasa lebih tenang, dan kamu bisa bangun dengan tubuh yang lebih ringan.",
      },
      "nutrition-highest": {
        highlight:
          "Di antara semuanya, pola makan dan energimu sepertinya yang paling sering terlewat akhir-akhir ini.",
        suggestion:
          "Tidak perlu langsung sempurna. Makan sesuatu yang hangat hari ini pun sudah cukup berarti untuk tubuhmu.",
      },
      "activity-highest": {
        highlight:
          "Di antara semuanya, pekerjaan atau aktivitasmu sepertinya yang paling banyak menguras tenagamu akhir-akhir ini.",
        suggestion:
          "Semoga kamu bisa menyisakan sedikit waktu untuk dirimu sendiri, di luar semua hal yang harus kamu selesaikan.",
      },
      "all-settled": {
        highlight: null,
        suggestion:
          "Meski semuanya sedang cukup baik, kamu tetap berhak beristirahat tanpa harus menunggu sampai benar-benar lelah.",
      },
    },
  },

  /**
   * Movement tuning, in world units per second. Tuned together: the jump
   * clears ~112px of height and ~184px of gap, which comfortably covers every
   * hole and step in `src/game/level.ts`.
   */
  gameplay: {
    moveSpeed: 230,
    jumpVelocity: -560,
    gravity: 1400,
    /**
     * On-screen height of the cat; drives the scale of both cat textures, so
     * idle, walking, jumping, ducking, dead and respawn all share it. Trimmed
     * from 98 so the cat sits in proportion to the ground, bats and route —
     * `PLAYER_BODY` in `src/game/level.ts` was scaled to match.
     */
    characterHeight: 84,
    /** Starting spot, near the bottom-left of the level. */
    startX: 120,
    /** Every bat's constant leftward speed. */
    batSpeed: 170,
  },

  /**
   * The final three-bat timing-ring sequence, past Checkpoint 2's puzzle. All
   * player-facing text is Bahasa Indonesia, matching the rest of the game.
   */
  boss: {
    /** First attempt: normal difficulty. */
    firstAttemptTitle: "Tekan F",
    firstAttemptInstruction: "Tekan F tepat saat lingkaran menyatu!",
    /** Second attempt: the same challenge, slower and far more forgiving. */
    lastChanceTitle: "Last Chance!",
    lastChanceInstruction: "Tekan F saat lingkaran bertemu",
    /** Accessible name for the on-screen equivalent of the F key. */
    touchActionLabel: "Tekan F",
    /** How much slower the cat moves while the encounter is running. */
    slowMoveMultiplier: 0.35,
    /**
     * Lead-in before a ring starts shrinking. Presses during it are ignored, so
     * the window cannot be won by mashing F before it opens — and the second
     * attempt gets a longer beat, which is what "Last Chance!" is read during.
     */
    ringDelayMs: 380,
    lastChancePauseMs: 620,
    ring: {
      /** Where the shrinking ring starts. */
      startRadius: 92,
      /** The fixed ring the shrinking one has to land inside. */
      targetRadius: 46,
      /** Where the shrinking ring would end if never pressed. */
      endRadius: 8,
      /**
       * One entry per attempt. `tolerance` is a fraction of the whole radius
       * sweep (`startRadius - endRadius`, so 84px), which makes the two windows
       * directly comparable: attempt 1 allows ±6.7px — about a 112ms window at
       * its speed — and attempt 2 allows ±13.4px over a longer sweep, roughly
       * 350ms. So the second chance is a little over three times as forgiving.
       */
      attempts: [
        { durationMs: 1400, tolerance: 0.08 },
        { durationMs: 2200, tolerance: 0.16 },
      ],
    },
  },

  /**
   * Day/night visual preference. Kept under its own key so wiping gameplay
   * progress does not throw away a harmless display choice.
   */
  theme: {
    storageKey: "birthday-game-theme-v1",
    dayLabel: "Siang",
    nightLabel: "Malam",
    /** Accessible name for the segmented control. */
    groupLabel: "Mode tampilan",
    day: birthdayTheme,
    night: birthdayNightTheme,
  },
  assets: birthdayAssets,
} as const;

export type BirthdayTheme = typeof birthdayTheme;
export type BirthdayAssets = typeof birthdayAssets;
export type BirthdayConfig = typeof birthdayConfig;
