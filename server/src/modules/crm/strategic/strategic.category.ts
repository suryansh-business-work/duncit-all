import type { StrategicEntityDoc } from './strategic.model';
import { categoryNames } from './strategic.partners';

/** Keeping only the records in the categories somebody asked for. */

export interface CategoryFilter {
  ids: ReadonlySet<string>;
  names: ReadonlySet<string>;
}

export async function categoryFilter({ category_ids }: { category_ids: readonly string[] }): Promise<CategoryFilter | null> {
  if (category_ids.length === 0) return null;
  const names = await categoryNames(category_ids);
  return { ids: new Set(category_ids), names: new Set([...names.values()].map((name) => name.toLowerCase())) };
}

/** In one of the categories asked for, by id, or by name when it carries no category of its own. */
export function inCategory(entity: StrategicEntityDoc, filter: CategoryFilter | null): boolean {
  if (!filter) return true;
  const own = [entity.super_category_id ?? '', ...entity.category_ids].filter(Boolean);
  return own.some((id) => filter.ids.has(id)) || entity.topics.some((topic) => filter.names.has(topic));
}
