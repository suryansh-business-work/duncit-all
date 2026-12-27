import { useMemo } from 'react';
import type { SurveyCategory } from './SuperCategoryGroup';

type TreeCategory = SurveyCategory & { is_active: boolean };

/** The flat category tree as super-categories and their children, with the count of leaves a person can pick. */
export function useSurveyTree(tree: TreeCategory[] | undefined) {
  return useMemo(() => {
    const map = new Map<string | null, SurveyCategory[]>();
    const active = (tree ?? []).filter((c) => c.is_active);
    active.forEach((c) => {
      const key = c.parent_id ?? null;
      map.set(key, [...(map.get(key) ?? []), c]);
    });
    const supersArr = map.get(null) ?? [];
    return {
      supers: supersArr,
      childrenByParent: map,
      total: active.length - supersArr.length,
      superIds: new Set(supersArr.map((s) => s.id)),
    };
  }, [tree]);
}
