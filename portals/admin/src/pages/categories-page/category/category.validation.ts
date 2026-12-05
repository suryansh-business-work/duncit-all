import { z } from 'zod';
import type { FormState, Level } from '../queries';

/**
 * The bounds the server holds a category to (category.model.ts /
 * category.service.ts), so the dialog rejects what the server would reject or
 * silently change, and says so next to the field instead of in one alert.
 */
export const CATEGORY_LIMITS = {
  name: { min: 2, max: 80 },
  icon: { max: 1000 },
  description: { max: 2000 },
  mediaText: { max: 4000 },
  sortOrder: { min: 0, max: 9999 },
  // The server clamps a size outside 1–200 without a word; say it here instead.
  iconSize: { min: 1, max: 200 },
  minPax: { min: 0, max: 50 },
  coHosts: { min: 1, max: 5 },
} as const;

type Translate = (key: string, options?: { vars?: Record<string, string | number> }) => string;

/** A field key: a FormState key, or `icon_layout_mweb.width` for a nested one. */
export type CategoryFieldErrors = Readonly<Record<string, string>>;

const whole = (t: Translate, bounds: { min: number; max: number }) =>
  z
    .number()
    .int(t('admin.categories.form.wholeRange', { vars: bounds }))
    .min(bounds.min, t('admin.categories.form.wholeRange', { vars: bounds }))
    .max(bounds.max, t('admin.categories.form.wholeRange', { vars: bounds }));

const text = (t: Translate, max: number) =>
  z.string().trim().max(max, t('admin.categories.form.tooLong', { vars: { max } }));

const layoutSchema = (t: Translate) =>
  z
    .object({ width: whole(t, CATEGORY_LIMITS.iconSize), height: whole(t, CATEGORY_LIMITS.iconSize) })
    .nullable();

/**
 * The dialog's schema for one level. Fields a level does not send are left out,
 * so a stale value in a hidden field can never block a save.
 */
export const makeCategoryFormSchema = (t: Translate, level: Level) => {
  const { name } = CATEGORY_LIMITS;
  const base = z.object({
    name: z
      .string()
      .trim()
      .min(1, t('admin.categories.form.nameRequired'))
      .min(name.min, t('admin.categories.form.nameMin', { vars: { min: name.min } }))
      .max(name.max, t('admin.categories.form.tooLong', { vars: { max: name.max } })),
    icon: text(t, CATEGORY_LIMITS.icon.max),
    icon_dark: text(t, CATEGORY_LIMITS.icon.max),
    description: text(t, CATEGORY_LIMITS.description.max),
    mediaText: text(t, CATEGORY_LIMITS.mediaText.max),
    sort_order: whole(t, CATEGORY_LIMITS.sortOrder),
  });
  if (level === 'CATEGORY') {
    return base.extend({ icon_layout_mweb: layoutSchema(t), icon_layout_native: layoutSchema(t) });
  }
  if (level === 'SUB') {
    return base.extend({ min_pax: whole(t, CATEGORY_LIMITS.minPax), max_co_hosts: whole(t, CATEGORY_LIMITS.coHosts) });
  }
  return base;
};

/** Every invalid field with its first message; empty when the form can be saved. */
export function categoryFieldErrors(form: FormState, level: Level, t: Translate): CategoryFieldErrors {
  const result = makeCategoryFormSchema(t, level).safeParse(form);
  if (result.success) return {};
  const errors: Record<string, string> = {};
  for (const issue of result.error.issues) {
    const key = issue.path.join('.');
    errors[key] ??= issue.message;
  }
  return errors;
}

/** A server refusal the dialog can pin on one field rather than show as a banner. */
export function serverFieldError(message: string | null, t: Translate): CategoryFieldErrors {
  if (message && /sibling with that name already exists/i.test(message)) {
    return { name: t('admin.categories.form.nameTaken') };
  }
  return {};
}
