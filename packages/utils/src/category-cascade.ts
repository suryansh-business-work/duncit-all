/**
 * The Super Category → Category → Sub Category cascade the filters on mWeb and
 * the app share (Saved Items, Search).
 */

export interface CascadeCategory {
  id: string;
  name: string;
  level: string;
  parent_id?: string | null;
}

export type CascadeLevel = 'SUPER' | 'CATEGORY' | 'SUB';

export const superCategories = <T extends CascadeCategory>(all: readonly T[]): T[] =>
  all.filter((c) => c.level === 'SUPER');

const childrenAt = <T extends CascadeCategory>(all: readonly T[], level: CascadeLevel, parentId: string): T[] =>
  parentId ? all.filter((c) => c.level === level && c.parent_id === parentId) : [];

/** Categories under a super category — none until one is chosen. */
export const categoriesUnder = <T extends CascadeCategory>(all: readonly T[], superId: string): T[] =>
  childrenAt(all, 'CATEGORY', superId);

/** Sub-categories under a category — none until one is chosen. */
export const subsUnder = <T extends CascadeCategory>(all: readonly T[], categoryId: string): T[] =>
  childrenAt(all, 'SUB', categoryId);

/** The chosen node at each level, read back from the one (deepest) id a filter
 * holds. An empty string is "not chosen". */
export function categoryPath<T extends CascadeCategory>(all: readonly T[], id: string): Record<CascadeLevel, string> {
  const byId = new Map(all.map((c) => [c.id, c]));
  const path: Record<CascadeLevel, string> = { SUPER: '', CATEGORY: '', SUB: '' };
  let node = byId.get(id);
  // Three levels, so a malformed loop in the tree cannot spin.
  for (let depth = 0; node && depth < 3; depth += 1) {
    if (node.level === 'SUPER' || node.level === 'CATEGORY' || node.level === 'SUB') path[node.level] = node.id;
    node = byId.get(node.parent_id ?? '');
  }
  return path;
}

export interface CascadeRow<T> {
  level: CascadeLevel;
  /** The id chosen at this level, or ''. */
  value: string;
  /** What this level offers; empty until the level above is chosen. */
  options: T[];
  /** The chosen option's name, or null. */
  selectedName: string | null;
  /** What choosing "All" at this level leaves selected: the level above. */
  allId: string;
  /** The row's localization key. */
  labelKey: string;
  /** Why the row offers nothing yet (the level above is not chosen), or null. */
  hintKey: string | null;
}

/** The filter sheet's three rows for the currently selected id. */
export function cascadeRows<T extends CascadeCategory>(all: readonly T[], id: string): CascadeRow<T>[] {
  const path = categoryPath(all, id);
  const row = (level: CascadeLevel, options: T[], allId: string, labelKey: string, hintKey: string | null) => ({
    level,
    value: path[level],
    options,
    selectedName: options.find((c) => c.id === path[level])?.name ?? null,
    allId,
    labelKey,
    hintKey,
  });
  return [
    row('SUPER', superCategories(all), '', 'mweb.common.superCategory', null),
    row(
      'CATEGORY',
      categoriesUnder(all, path.SUPER),
      path.SUPER,
      'mweb.common.category',
      path.SUPER ? null : 'mweb.search.chooseSuperFirst'
    ),
    row(
      'SUB',
      subsUnder(all, path.CATEGORY),
      path.CATEGORY || path.SUPER,
      'mweb.saved.subCategory',
      path.CATEGORY ? null : 'mweb.search.chooseCategoryFirst'
    ),
  ];
}
