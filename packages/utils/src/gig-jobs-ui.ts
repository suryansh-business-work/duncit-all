/**
 * How the Gig Jobs screens draw a gig, shared by mWeb and the native app so the
 * two never read differently: the picture for a category, the roles line and
 * the steps of the post form.
 */

import type { GigJobFormValues } from './gig-jobs';

/** The picture a category is drawn with — each app maps it to its own icon set. */
export type GigCategoryIconKey =
  | 'photo'
  | 'food'
  | 'decor'
  | 'music'
  | 'staff'
  | 'promo'
  | 'tech'
  | 'logistics'
  | 'workshop'
  | 'party'
  | 'sports'
  | 'other';

/** Read from the title, since an admin can add and rename categories. First match wins. */
const CATEGORY_WORDS: ReadonlyArray<[GigCategoryIconKey, readonly string[]]> = [
  ['photo', ['photo', 'video']],
  ['food', ['food', 'cater']],
  ['decor', ['decor']],
  ['music', ['entertain', 'music']],
  ['staff', ['staff', 'helper']],
  ['promo', ['market', 'promot']],
  ['tech', ['audio', 'technic']],
  ['logistics', ['logistic', 'operation']],
  ['workshop', ['workshop', 'expert']],
  ['party', ['party', 'social']],
  ['sports', ['sport', 'gaming']],
];

export function gigCategoryIconKey(title: string): GigCategoryIconKey {
  const words = title.toLowerCase();
  return CATEGORY_WORDS.find(([, needles]) => needles.some((needle) => words.includes(needle)))?.[0] ?? 'other';
}

/** The post form's three screens, and the fields each one validates before moving on. */
export const GIG_FORM_STEPS: readonly [
  ReadonlyArray<keyof GigJobFormValues>,
  ReadonlyArray<keyof GigJobFormValues>,
  ReadonlyArray<keyof GigJobFormValues>,
] = [
  ['poster_role', 'category_id', 'roles', 'title', 'description'],
  ['event_type', 'event_date', 'location_id', 'locality', 'location', 'budget', 'openings'],
  ['contact_name', 'contact_phone', 'contact_email'],
];

/** The fields of one step; a step past the end has none. */
export const gigFormStepFields = (step: number): ReadonlyArray<keyof GigJobFormValues> =>
  GIG_FORM_STEPS[step] ?? [];

/** The first step holding one of these fields — where a refused submit takes the poster. */
export function gigFormStepOf(fields: readonly string[]): number {
  const found = GIG_FORM_STEPS.findIndex((step) => step.some((field) => fields.includes(field)));
  return Math.max(found, 0);
}

/**
 * The post form's react-hook-form setup, the same on both apps: checked as each
 * field is left. The schema's output is the same shape, trimmed, so the caller's
 * resolver type is the form's own.
 */
export const gigJobFormOptions = <Resolver>(defaultValues: GigJobFormValues, resolver: unknown) => ({
  defaultValues,
  resolver: resolver as Resolver,
  mode: 'onBlur' as const,
});

/**
 * How the form moves between its steps, the same on both apps: forward only once
 * this step's fields pass, and back to the step holding a field refused at submit.
 */
export function gigFormStepMoves(
  step: number,
  setStep: (step: number) => void,
  validate: (fields: Array<keyof GigJobFormValues>) => Promise<boolean>,
) {
  return {
    next: async () => {
      if (await validate([...gigFormStepFields(step)])) setStep(step + 1);
    },
    showRefused: (errors: object) => setStep(gigFormStepOf(Object.keys(errors))),
  };
}

const STEP_KEY = ['gigJobs.form.stepWhat', 'gigJobs.form.stepWhen', 'gigJobs.form.contactSection'] as const;
const NEXT_KEY = ['gigJobs.form.nextWhen', 'gigJobs.form.nextContact'] as const;

export const gigFormStepKeys = (): readonly string[] => STEP_KEY;
/** What the button under a step is called; null on the last one, which submits. */
export const gigFormNextKey = (step: number): string | null => NEXT_KEY[step] ?? null;

const MAX_ROLES = 3;

/** 'Photographer · Videographer · Editor +2' — the roles a gig asks for, on one line. */
export function gigRolesText(roles: readonly string[]): string {
  const extra = roles.length - MAX_ROLES;
  const shown = roles.slice(0, MAX_ROLES).join(' · ');
  return extra > 0 ? `${shown} +${extra}` : shown;
}

/** 'Photography & Videography' → 'Photography' — what fits under a category tile. */
export function gigCategoryShortTitle(title: string): string {
  const ends = ['&', ','].map((mark) => title.indexOf(mark)).filter((at) => at >= 0);
  return title.slice(0, Math.min(title.length, ...ends)).trim();
}
