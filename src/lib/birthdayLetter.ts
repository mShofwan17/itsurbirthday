import { birthdayConfig } from "@/config/birthday";

import { resolveConditionConclusion } from "./conditionConclusion";
import type { BirthdayQuizResult } from "./quizStorage";

export type BirthdayLetterSectionKind =
  | "heading"
  | "opening"
  | "condition"
  | "highlight"
  | "suggestion"
  | "birthday-wish"
  | "closing";

export type BirthdayLetterSection = {
  readonly id: string;
  readonly kind: BirthdayLetterSectionKind;
  readonly text: string;
};

/**
 * Builds the letter as an ordered list of sections, ready for the typewriter to
 * reveal. Every sentence comes from `birthdayConfig.finalLetter`, and the
 * condition wording comes from `resolveConditionConclusion` — the component that
 * renders this never decides what it says.
 *
 * When the saved answers are missing or incomplete the condition, highlight and
 * suggestion sections are replaced by one generic supportive paragraph rather
 * than a guessed result.
 */
export const buildBirthdayLetter = (
  quizResult: BirthdayQuizResult | null,
): readonly BirthdayLetterSection[] => {
  const letter = birthdayConfig.finalLetter;
  const conclusion = resolveConditionConclusion(quizResult);

  const sections: BirthdayLetterSection[] = [
    { id: "heading", kind: "heading", text: letter.heading },
    { id: "opening", kind: "opening", text: letter.opening },
  ];

  if (conclusion) {
    const insight = letter.insights[conclusion.insight];

    sections.push({
      id: "condition",
      kind: "condition",
      text: letter.conditions[conclusion.category],
    });

    // At most two reflection paragraphs: the highlight is skipped entirely when
    // nothing in particular stands out.
    if (insight.highlight) {
      sections.push({
        id: "highlight",
        kind: "highlight",
        text: insight.highlight,
      });
    }

    sections.push({
      id: "suggestion",
      kind: "suggestion",
      text: insight.suggestion,
    });
  } else {
    sections.push({
      id: "condition-fallback",
      kind: "condition",
      text: letter.missingData,
    });
  }

  sections.push(
    { id: "wish", kind: "birthday-wish", text: letter.birthdayWish },
    { id: "supportive", kind: "closing", text: letter.supportiveClosing },
    { id: "closing", kind: "closing", text: letter.finalClosing },
  );

  return sections;
};

/** Plain-text letter for screen readers, so the typing never gets announced. */
export const letterToPlainText = (
  sections: readonly BirthdayLetterSection[],
): string => sections.map((section) => section.text).join("\n\n");
