// Shared by the server loader (briefs.ts) and the client form. No Node imports here.

export const CHOICE_TYPES = ['single', 'multi'] as const;
export const INPUT_TYPES = ['text', 'textarea', 'email', 'tel', 'url', 'number', 'date'] as const;
export const FIELD_TYPES = [...CHOICE_TYPES, ...INPUT_TYPES] as const;

export type BriefFieldType = (typeof FIELD_TYPES)[number];

type QuestionBase = {
  id: string;
  text: string;
  /** Helper text under the question. Line breaks are kept. */
  hint?: string;
  placeholder?: string;
  required?: boolean;
  showIf?: { id: string; includes?: string[]; excludes?: string[] };
};

export type ChoiceQuestion = QuestionBase & {
  type: (typeof CHOICE_TYPES)[number];
  options: string[];
  /** One image per option, same order, shown as picture cards. Paths under /public. */
  images?: string[];
  /** Adds an "Other:" free-text field. Defaults to true. */
  allowOther?: boolean;
  /** Options marked with a "recommended" icon and tooltip. */
  recommended?: string[];
  /** Tooltip text for the recommended options; defaults to a generic line from translations. */
  recommendedNote?: string;
};

export type InputQuestion = QuestionBase & {
  type: (typeof INPUT_TYPES)[number];
};

export type BriefQuestion = ChoiceQuestion | InputQuestion;

export function isChoiceQuestion(q: BriefQuestion): q is ChoiceQuestion {
  return (CHOICE_TYPES as readonly string[]).includes(q.type);
}

export type BriefPage = {
  title: string;
  description?: string;
  questions: BriefQuestion[];
};

export type Brief = {
  slug: string;
  /** Language of the questions; the form's buttons follow it, not the URL or the browser. */
  locale: 'pl' | 'en';
  client: string;
  /** Header bar and button colour, e.g. "#4f7d6f". */
  accent?: string;
  title: string;
  intro: string;
  outro?: string;
  pages: BriefPage[];
};
