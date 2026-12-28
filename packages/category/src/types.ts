/** The three cascading levels of the category tree. */
export type CategoryLevel = 'super' | 'category' | 'sub';

/** One admin-managed Category document (Super / Category / Sub). */
export interface CategoryDoc {
  id: string;
  name: string;
  slug: string;
  level: 'SUPER' | 'CATEGORY' | 'SUB';
  parent_id?: string | null;
  /** SUB level only: the fewest people this activity needs. 0 = no minimum. */
  min_pax?: number | null;
}

export { EMPTY_CATEGORY, type AdminCategoryValue } from '@duncit/utils';
