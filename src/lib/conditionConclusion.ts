import type { ConditionMetricKey } from "@/config/birthday";

import type { BirthdayQuizAnswers, BirthdayQuizResult } from "./quizStorage";
import { CONDITION_METRIC_KEYS, sumConditionWeight } from "./quizStorage";

/**
 * Reads the four weighted Checkpoint 1 answers and turns them into a warm
 * reflection. Pure and UI-free: the letter component asks for a category and an
 * insight, never for a number.
 *
 * Question 5 (`preferredGift`) is deliberately absent from every function here —
 * it only ever picks a decorative image, and must not influence the reflection.
 */

/** Internal buckets for `totalConditionWeight` (0–12). Never shown as text. */
export type ConditionCategory =
  | "relatively-well"
  | "slightly-tired"
  | "quite-burdened"
  | "needs-support";

/**
 * Which reflection applies. Resolved by a fixed priority order so the same
 * answers always produce the same letter.
 */
export type ConditionInsightKey =
  | "all-elevated"
  | "mood-only"
  | "body-only"
  | "mood-and-sleep"
  | "mood-and-activity"
  | "sleep-and-nutrition"
  | "mood-highest"
  | "sleep-highest"
  | "nutrition-highest"
  | "activity-highest"
  | "all-settled";

/** A weight of 2 ("cukup terganggu") or 3 is treated as asking for attention. */
const ELEVATED = 2;

const weightOf = (
  answers: BirthdayQuizAnswers,
  key: ConditionMetricKey,
): number => answers[key]?.weight ?? 0;

export const resolveConditionCategory = (
  totalConditionWeight: number,
): ConditionCategory => {
  if (totalConditionWeight <= 2) {
    return "relatively-well";
  }
  if (totalConditionWeight <= 5) {
    return "slightly-tired";
  }
  if (totalConditionWeight <= 8) {
    return "quite-burdened";
  }
  return "needs-support";
};

/**
 * Picks the single most meaningful reflection, in the documented priority order:
 * everything elevated, then a lopsided mind/body split, then the paired
 * combinations, then whichever metric stands out on its own, and finally the
 * settled case.
 */
export const resolveConditionInsight = (
  answers: BirthdayQuizAnswers,
): ConditionInsightKey => {
  const mood = weightOf(answers, "mood");
  const sleep = weightOf(answers, "sleep");
  const nutrition = weightOf(answers, "nutrition");
  const activity = weightOf(answers, "activity");

  const allElevated =
    mood >= ELEVATED &&
    sleep >= ELEVATED &&
    nutrition >= ELEVATED &&
    activity >= ELEVATED;
  if (allElevated) {
    return "all-elevated";
  }

  // Heavy in the mind while the routine still looks steady.
  if (
    mood >= ELEVATED &&
    sleep < ELEVATED &&
    nutrition < ELEVATED &&
    activity < ELEVATED
  ) {
    return "mood-only";
  }

  // The body is running down while the mood is holding up.
  if (mood < ELEVATED && (sleep >= ELEVATED || nutrition >= ELEVATED)) {
    return "body-only";
  }

  if (mood >= ELEVATED && sleep >= ELEVATED) {
    return "mood-and-sleep";
  }
  if (mood >= ELEVATED && activity >= ELEVATED) {
    return "mood-and-activity";
  }
  if (sleep >= ELEVATED && nutrition >= ELEVATED) {
    return "sleep-and-nutrition";
  }

  // Whatever stands out most on its own. Ties fall to question order.
  const ranked: readonly (readonly [ConditionMetricKey, number])[] = [
    ["mood", mood],
    ["sleep", sleep],
    ["nutrition", nutrition],
    ["activity", activity],
  ];
  const highest = ranked.reduce((best, entry) =>
    entry[1] > best[1] ? entry : best,
  );

  if (highest[1] < ELEVATED) {
    return "all-settled";
  }

  switch (highest[0]) {
    case "mood":
      return "mood-highest";
    case "sleep":
      return "sleep-highest";
    case "nutrition":
      return "nutrition-highest";
    case "activity":
      return "activity-highest";
  }
};

export type ConditionConclusion = {
  readonly category: ConditionCategory;
  readonly insight: ConditionInsightKey;
};

/** Only the four weighted metrics matter here — never the gift answer. */
const hasEveryConditionAnswer = (answers: BirthdayQuizAnswers): boolean =>
  CONDITION_METRIC_KEYS.every((key) => answers[key] !== null);

/**
 * The whole reflection for a finished quiz, or `null` when the stored answers
 * are missing or incomplete — in which case the letter falls back to a generic
 * supportive paragraph rather than inventing a result.
 *
 * The completeness check looks at the four weighted metrics only, deliberately
 * *not* at `preferredGift`: which gift was chosen must never decide whether a
 * reflection appears, any more than it decides what the reflection says.
 */
export const resolveConditionConclusion = (
  result: BirthdayQuizResult | null,
): ConditionConclusion | null => {
  if (!result || !result.completed || !hasEveryConditionAnswer(result.answers)) {
    return null;
  }

  return {
    category: resolveConditionCategory(sumConditionWeight(result.answers)),
    insight: resolveConditionInsight(result.answers),
  };
};
