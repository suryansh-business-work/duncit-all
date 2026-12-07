import { useId, useState } from 'react';
import { type BookingCopy, type CategoryScope, missingScope, pickScope, sortCategories, CATEGORIES, type CategoryLevel, type CategoryOption } from '@duncit/earn-meeting';
import { LoadState } from './LoadState';
import { ERROR, FIELD, LABEL, PRIMARY_BUTTON } from './ui';
import { useGqlQuery } from '@duncit/earn-meeting/react';

function useLevel(url: string, level: CategoryLevel, parentId: string, copy: BookingCopy) {
  const enabled = level === 'SUPER' || !!parentId;
  const query = useGqlQuery<{ categories: CategoryOption[] }>(url, CATEGORIES, { level, parent_id: parentId || null }, enabled, copy.loadFailed);
  return { ...query, options: sortCategories(query.data?.categories ?? []) };
}

interface Props {
  graphqlUrl: string;
  copy: BookingCopy;
  initial: CategoryScope;
  submitting: boolean;
  onContinue: (scope: CategoryScope) => void;
}

/**
 * Super → Category → Sub, the picker the apps' Earn gate opens with. A level is
 * required only when it has options, so a leaf category never dead-ends.
 */
export function CategoryStep({ graphqlUrl, copy, initial, submitting, onContinue }: Readonly<Props>) {
  const [scope, setScope] = useState<CategoryScope>(initial);
  const [error, setError] = useState<string | null>(null);
  const supers = useLevel(graphqlUrl, 'SUPER', '', copy);
  const cats = useLevel(graphqlUrl, 'CATEGORY', scope.super_category_id, copy);
  const subs = useLevel(graphqlUrl, 'SUB', scope.category_id, copy);
  const errorId = useId();

  const pick = (level: keyof CategoryScope, id: string) => {
    setError(null);
    setScope((s) => pickScope(s, level, id));
  };

  const submit = () => {
    const missing = missingScope(scope, cats.options.length, subs.options.length, copy);
    if (missing) setError(missing);
    else onContinue(scope);
  };

  const field = (label: string, level: keyof CategoryScope, options: CategoryOption[]) => (
    <div>
      <label className={LABEL} htmlFor={`${errorId}-${level}`}>
        {label}
      </label>
      <select
        id={`${errorId}-${level}`}
        className={FIELD}
        value={scope[level]}
        onChange={(event) => pick(level, event.target.value)}
        aria-describedby={error ? errorId : undefined}
      >
        <option value="">{copy.choose}</option>
        {options.map((option) => (
          <option key={option.id} value={option.id}>
            {option.name}
          </option>
        ))}
      </select>
    </div>
  );

  const failed = supers.error ?? cats.error ?? subs.error;
  const loading = supers.loading || cats.loading || subs.loading;
  const reload = () => {
    for (const level of [supers, cats, subs]) level.reload();
  };

  return (
    <div className="grid gap-5">
      {field(copy.superLabel, 'super_category_id', supers.options)}
      {cats.options.length > 0 ? field(copy.categoryLabel, 'category_id', cats.options) : null}
      {subs.options.length > 0 ? field(copy.subLabel, 'sub_category_id', subs.options) : null}
      <LoadState loading={loading} error={failed} onRetry={reload} loadingLabel={copy.loading} retryLabel={copy.retry} />
      {error ? (
        <p id={errorId} role="alert" className={ERROR}>
          {error}
        </p>
      ) : null}
      <div>
        <button type="button" className={PRIMARY_BUTTON} onClick={submit} disabled={submitting || loading}>
          {submitting ? copy.loading : copy.continue}
          <i className="fa-solid fa-arrow-right" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
