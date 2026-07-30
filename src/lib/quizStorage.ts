import type {
  ConditionMetricKey,
  ConditionWeight,
} from "@/config/birthday";
import { birthdayConfig } from "@/config/birthday";

export type ConditionMetricAnswer = {
  readonly selectedOption: string;
  readonly weight: ConditionWeight;
};

export type BirthdayQuizAnswers = {
  readonly mood: ConditionMetricAnswer | null;
  readonly sleep: ConditionMetricAnswer | null;
  readonly nutrition: ConditionMetricAnswer | null;
  readonly activity: ConditionMetricAnswer | null;
  readonly preferredGift: string | null;
};

export type BirthdayQuizResult = {
  readonly version: 1;
  readonly completed: boolean;
  readonly completedAt: string | null;
  readonly answers: BirthdayQuizAnswers;
  readonly totalConditionWeight: number;
};

export const QUIZ_SCHEMA_VERSION = 1;

/** The four weighted metrics, in question order. */
export const CONDITION_METRIC_KEYS: readonly ConditionMetricKey[] = [
  "mood",
  "sleep",
  "nutrition",
  "activity",
];

export const createEmptyQuizResult = (): BirthdayQuizResult => ({
  version: QUIZ_SCHEMA_VERSION,
  completed: false,
  completedAt: null,
  answers: {
    mood: null,
    sleep: null,
    nutrition: null,
    activity: null,
    preferredGift: null,
  },
  totalConditionWeight: 0,
});

/** Sums the four condition weights. Derived, never trusted from storage. */
export const sumConditionWeight = (answers: BirthdayQuizAnswers): number =>
  CONDITION_METRIC_KEYS.reduce(
    (total, key) => total + (answers[key]?.weight ?? 0),
    0,
  );

/** True only when all five questions have a stored answer. */
export const hasEveryAnswer = (answers: BirthdayQuizAnswers): boolean =>
  CONDITION_METRIC_KEYS.every((key) => answers[key] !== null) &&
  answers.preferredGift !== null;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const isConditionWeight = (value: unknown): value is ConditionWeight =>
  value === 0 || value === 1 || value === 2 || value === 3;

/** Returns null for anything that is not a well-formed answer. */
const parseMetricAnswer = (value: unknown): ConditionMetricAnswer | null => {
  if (!isRecord(value)) {
    return null;
  }

  const { selectedOption, weight } = value;
  if (typeof selectedOption !== "string" || selectedOption.length === 0) {
    return null;
  }
  if (!isConditionWeight(weight)) {
    return null;
  }

  return { selectedOption, weight };
};

const parseTimestamp = (value: unknown): string | null => {
  if (typeof value !== "string" || Number.isNaN(Date.parse(value))) {
    return null;
  }
  return value;
};

/**
 * Rebuilds the result field by field, keeping whatever is valid and discarding
 * the rest. A record from a different schema version is dropped entirely.
 *
 * `completed` and `totalConditionWeight` are both *re-derived* rather than
 * trusted, so a hand-edited or truncated record can never claim completion it
 * does not have, nor report a weight that disagrees with its answers.
 */
export const parseQuizResult = (raw: unknown): BirthdayQuizResult | null => {
  if (!isRecord(raw) || raw.version !== QUIZ_SCHEMA_VERSION) {
    return null;
  }

  const storedAnswers = isRecord(raw.answers) ? raw.answers : {};
  const preferredGift =
    typeof storedAnswers.preferredGift === "string" &&
    storedAnswers.preferredGift.length > 0
      ? storedAnswers.preferredGift
      : null;

  const answers: BirthdayQuizAnswers = {
    mood: parseMetricAnswer(storedAnswers.mood),
    sleep: parseMetricAnswer(storedAnswers.sleep),
    nutrition: parseMetricAnswer(storedAnswers.nutrition),
    activity: parseMetricAnswer(storedAnswers.activity),
    preferredGift,
  };

  const completed = raw.completed === true && hasEveryAnswer(answers);

  return {
    version: QUIZ_SCHEMA_VERSION,
    completed,
    completedAt: completed ? parseTimestamp(raw.completedAt) : null,
    answers,
    totalConditionWeight: sumConditionWeight(answers),
  };
};

/**
 * Reads the saved quiz. Returns null when there is nothing usable — missing,
 * unparseable, wrong version or structurally invalid all land here, so callers
 * only ever see a valid result or nothing.
 */
export const readQuizResult = (): BirthdayQuizResult | null => {
  if (typeof window === "undefined") {
    return null;
  }

  try {
    const raw = window.localStorage.getItem(birthdayConfig.quiz.storageKey);
    if (raw === null) {
      return null;
    }
    return parseQuizResult(JSON.parse(raw));
  } catch {
    // Unavailable storage (private mode, disabled cookies) or invalid JSON.
    return null;
  }
};

/** Best-effort write; a full or blocked storage must not break the game. */
export const writeQuizResult = (result: BirthdayQuizResult): void => {
  if (typeof window === "undefined") {
    return;
  }

  try {
    window.localStorage.setItem(
      birthdayConfig.quiz.storageKey,
      JSON.stringify(result),
    );
  } catch {
    // Answers stay in React state for this session; nothing else to do.
  }
};

export const clearQuizResult = (): void => {
  if (typeof window === "undefined") {
    return;
  }

  try {
    window.localStorage.removeItem(birthdayConfig.quiz.storageKey);
  } catch {
    // Nothing to clean up if storage is unavailable.
  }
};

/**
 * Index of the first question without a stored answer, so a partially answered
 * quiz resumes where it stopped instead of starting over.
 */
export const firstUnansweredIndex = (
  result: BirthdayQuizResult | null,
): number => {
  if (!result) {
    return 0;
  }

  const index = birthdayConfig.quiz.questions.findIndex((question) =>
    question.type === "gift"
      ? result.answers.preferredGift === null
      : result.answers[question.metricKey] === null,
  );

  return index === -1 ? 0 : index;
};
