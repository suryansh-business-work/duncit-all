import type { BookingCopy } from './copy';
import type { CategoryScope } from './flow';
import type { CategoryOption } from './operations';

/** The options a level offers: retired ones hidden, then the admin's order, then by name. */
export const sortCategories = (options: readonly CategoryOption[]): CategoryOption[] =>
  options
    .filter((option) => option.is_active !== false)
    .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0) || a.name.localeCompare(b.name));

/**
 * What the category step still needs, as the sentence to show, or null when
 * the choice is complete. A level with no options under the picked parent is
 * not asked for, the way the apps' Earn gate walks it.
 */
export function missingScope(scope: CategoryScope, categoryCount: number, subCount: number, copy: BookingCopy): string | null {
  if (!scope.super_category_id) return copy.pickSuper;
  if (categoryCount > 0 && !scope.category_id) return copy.pickCategory;
  if (subCount > 0 && !scope.sub_category_id) return copy.pickSub;
  return null;
}

/** A pick at one level clears every level under it, so a stale sub-category never travels with a new category. */
export function pickScope(scope: CategoryScope, level: keyof CategoryScope, id: string): CategoryScope {
  if (level === 'super_category_id') return { super_category_id: id, category_id: '', sub_category_id: '' };
  if (level === 'category_id') return { ...scope, category_id: id, sub_category_id: '' };
  return { ...scope, sub_category_id: id };
}
