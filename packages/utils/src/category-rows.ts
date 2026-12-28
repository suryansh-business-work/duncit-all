/**
 * The structured value the picker emits. Consumers read only what they persist
 * — e.g. a Club stores super_id (super_category_id) + sub_id (category_id) — but
 * the picker always fills the whole shape from the admin tree so nothing drifts.
 */
export interface AdminCategoryValue {
  super_id: string;
  super_name: string;
  /** The middle CATEGORY level (narrows the sub list). */
  category_id: string;
  category_name: string;
  sub_id: string;
  sub_name: string;
}

export const EMPTY_CATEGORY: AdminCategoryValue = {
  super_id: '',
  super_name: '',
  category_id: '',
  category_name: '',
  sub_id: '',
  sub_name: '',
};

/** Super, Category and Sub all chosen — the only row a server accepts. */
export const isCompleteCategory = (
  row?: Pick<AdminCategoryValue, 'super_id' | 'category_id' | 'sub_id'> | null,
): boolean => !!(row?.super_id && row.category_id && row.sub_id);

/**
 * The indexes of the rows whose sub category an EARLIER row already carries.
 * The first row to name a sub category keeps it (it may be the primary); a row
 * with no sub category chosen yet is never a duplicate. Pure, so a Zod schema
 * and the rows field flag exactly the same rows.
 */
export function duplicateCategoryRows(rows: readonly Pick<AdminCategoryValue, 'sub_id'>[]): Set<number> {
  const seen = new Set<string>();
  const duplicates = new Set<number>();
  rows.forEach((row, index) => {
    if (!row.sub_id) return;
    if (seen.has(row.sub_id)) duplicates.add(index);
    seen.add(row.sub_id);
  });
  return duplicates;
}
