import { useState } from 'react';
import { missingScope, pickScope, sortCategories } from '../categories';
import type { BookingCopy } from '../copy';
import type { CategoryScope } from '../flow';
import { CATEGORIES, type CategoryLevel, type CategoryOption } from '../operations';
import { useGqlQuery } from './useGqlQuery';

/** One level of the picker: read only once its parent is chosen (the top level always), in display order. */
function useLevel(url: string, level: CategoryLevel, parentId: string, copy: BookingCopy) {
  const enabled = level === 'SUPER' || !!parentId;
  const query = useGqlQuery<{ categories: CategoryOption[] }>(url, CATEGORIES, { level, parent_id: parentId || null }, enabled, copy.loadFailed);
  return { ...query, options: sortCategories(query.data?.categories ?? []) };
}

/**
 * Super → Category → Sub, the picker the apps' Earn gate opens with. A level is
 * required only when it has options, so a leaf category never dead-ends.
 */
export function useCategoryPicker(graphqlUrl: string, copy: BookingCopy, initial: CategoryScope, onContinue: (scope: CategoryScope) => void) {
  const [scope, setScope] = useState<CategoryScope>(initial);
  const [error, setError] = useState<string | null>(null);
  const supers = useLevel(graphqlUrl, 'SUPER', '', copy);
  const cats = useLevel(graphqlUrl, 'CATEGORY', scope.super_category_id, copy);
  const subs = useLevel(graphqlUrl, 'SUB', scope.category_id, copy);

  const pick = (level: keyof CategoryScope, id: string) => {
    setError(null);
    setScope((current) => pickScope(current, level, id));
  };

  const submit = () => {
    const missing = missingScope(scope, cats.options.length, subs.options.length, copy);
    if (missing) setError(missing);
    else onContinue(scope);
  };

  const reload = () => {
    for (const level of [supers, cats, subs]) level.reload();
  };

  return {
    scope,
    error,
    supers: supers.options,
    cats: cats.options,
    subs: subs.options,
    pick,
    submit,
    failed: supers.error ?? cats.error ?? subs.error,
    loading: supers.loading || cats.loading || subs.loading,
    reload,
  };
}
