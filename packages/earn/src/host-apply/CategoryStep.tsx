import { useState } from 'react';
import { Alert, Autocomplete, CircularProgress, Stack, TextField } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { PinnedAction, useHasPinnedBar } from '@duncit/ui/pinned-action';
import { type CategoryOption } from './queries';
import { useCategoryLevel } from './useCategoryLevel';
import { categoryName, optionWithTestId } from './categoryOption';
import { CategoryChips } from './CategoryChips';

export interface CategoryScope {
  super_category_id: string;
  category_id: string;
  sub_category_id: string;
}

/** Display names for the chosen Super/Category/Sub — shown in the summary banner. */
export interface CategoryLabels {
  super: string;
  category: string;
  sub: string;
}

const EMPTY_SCOPE: CategoryScope = { super_category_id: '', category_id: '', sub_category_id: '' };

interface Props {
  submitting: boolean;
  onContinue: (scope: CategoryScope, labels: CategoryLabels) => void;
  /** Leaf category ids the caller already holds/has pending — greyed out in the picker.
   * Omitted (default) → no option is disabled, so the shared survey-gate is unaffected. */
  disabledIds?: string[];
  /** Prior selection to seed the picker with when re-entered to edit. */
  initialScope?: CategoryScope;
}

/**
 * Super → Category → Sub picker shown before the survey; resolves which survey
 * to ask. A surface that pins its main action (mWeb) draws the levels as pills,
 * as the app does; a console keeps the three searchable fields.
 */
export function CategoryStep({
  submitting,
  onContinue,
  disabledIds,
  initialScope,
}: Readonly<Props>) {
  const [scope, setScope] = useState<CategoryScope>(initialScope ?? EMPTY_SCOPE);
  const disabledSet = new Set(disabledIds ?? []);
  const pills = useHasPinnedBar();
  const [error, setError] = useState<string | null>(null);
  const supers = useCategoryLevel('SUPER', '');
  const cats = useCategoryLevel('CATEGORY', scope.super_category_id);
  const subs = useCategoryLevel('SUB', scope.category_id);

  const pick = (level: keyof CategoryScope, id: string) => {
    setError(null);
    if (level === 'super_category_id') setScope({ super_category_id: id, category_id: '', sub_category_id: '' });
    else if (level === 'category_id') setScope((s) => ({ ...s, category_id: id, sub_category_id: '' }));
    else setScope((s) => ({ ...s, sub_category_id: id }));
  };

  // A level is required only when it actually has options to choose from —
  // a leaf super/category has no children, so we don't dead-end the user.
  const firstMissing = (): string | null => {
    if (!scope.super_category_id) return 'Please select a Super Category.';
    if (cats.options.length > 0 && !scope.category_id) return 'Please select a Category.';
    if (subs.options.length > 0 && !scope.sub_category_id) return 'Please select a Sub-Category.';
    return null;
  };


  const onSubmit = () => {
    const missing = firstMissing();
    if (missing) { setError(missing); return; }
    setError(null);
    onContinue(scope, {
      super: categoryName(supers.options, scope.super_category_id),
      category: categoryName(cats.options, scope.category_id),
      sub: categoryName(subs.options, scope.sub_category_id),
    });
  };

  const field = (
    testId: string,
    label: string,
    level: keyof CategoryScope,
    list: CategoryOption[],
    loading: boolean,
    disabled: boolean,
  ) => pills ? (
    <CategoryChips
      testId={testId}
      label={label}
      options={list}
      value={scope[level]}
      disabledIds={disabledSet}
      onPick={(id) => pick(level, id)}
    />
  ) : (
    <Autocomplete
      data-testid={testId}
      options={list.map((c) => c.id)}
      value={scope[level] || null}
      getOptionLabel={(id) => categoryName(list, id)}
      renderOption={optionWithTestId(testId, list)}
      onChange={(_, v) => pick(level, v ?? '')}
      getOptionDisabled={(id) => disabledSet.has(id)}
      loading={loading}
      disabled={disabled}
      renderInput={(p) => <TextField {...p} label={label} size="small" />}
    />
  );

  const catRequired = cats.options.length > 0;
  const subRequired = subs.options.length > 0;

  return (
    <Stack data-testid="category-step" spacing={2}>
      {pills && supers.loading && supers.options.length === 0 ? (
        <CircularProgress size={24} data-testid="category-step-loading" sx={{ alignSelf: 'center' }} />
      ) : null}
      {field('category-step-super', 'Super Category *', 'super_category_id', supers.options, supers.loading, false)}
      {field(
        'category-step-category',
        catRequired ? 'Category *' : 'Category',
        'category_id',
        cats.options,
        cats.loading,
        !scope.super_category_id,
      )}
      {field(
        'category-step-sub',
        subRequired ? 'Sub-Category *' : 'Sub-Category',
        'sub_category_id',
        subs.options,
        subs.loading,
        !scope.category_id,
      )}
      <PinnedAction testId="category-step-bar">
        {error && <Alert data-testid="category-error" severity="warning">{error}</Alert>}
        <DuncitButton
          data-testid="primary-action"
          variant="contained"
          size="large"
          fullWidth
          disabled={submitting}
          onClick={onSubmit}
        >
          {submitting ? 'Loading…' : 'Continue'}
        </DuncitButton>
      </PinnedAction>
    </Stack>
  );
}
