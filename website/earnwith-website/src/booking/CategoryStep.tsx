import { useId } from 'react';
import type { CategoryOption, CategoryScope } from '@duncit/earn-meeting';
import { useCategoryPicker, type CategoryStepProps } from '@duncit/earn-meeting/react';
import { LoadState } from './LoadState';
import { ERROR, FIELD, LABEL, PRIMARY_BUTTON } from './ui';

/**
 * Super → Category → Sub, the picker the apps' Earn gate opens with. A level is
 * required only when it has options, so a leaf category never dead-ends.
 */
export function CategoryStep({ graphqlUrl, copy, initial, submitting, onContinue }: Readonly<CategoryStepProps>) {
  const { scope, error, supers, cats, subs, pick, submit, failed, loading, reload } = useCategoryPicker(graphqlUrl, copy, initial, onContinue);
  const errorId = useId();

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

  return (
    <div className="grid gap-5">
      {field(copy.superLabel, 'super_category_id', supers)}
      {cats.length > 0 ? field(copy.categoryLabel, 'category_id', cats) : null}
      {subs.length > 0 ? field(copy.subLabel, 'sub_category_id', subs) : null}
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
