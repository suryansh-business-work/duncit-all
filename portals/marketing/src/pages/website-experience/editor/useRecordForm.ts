import { useCallback, useEffect, useMemo } from 'react';
import { useForm, type DefaultValues, type FieldPath, type Resolver, type UseFormReturn } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import type { WebsiteExperienceIssue } from '@duncit/gql-types';
import type { z } from 'zod';
import type { Translate } from '@duncit/shell';
import { useTranslation } from '@duncit/app-settings';
import type { ComponentRules } from '../component-form';
import { formPath, stepOf, type StepKey } from '../errors';
import type { ExperienceFormValues, Registry } from '../types';

interface Args<V extends ExperienceFormValues> {
  registry: Registry;
  initial: V;
  schema: (t: Translate, rules: ComponentRules) => z.ZodType<V, V>;
}

export interface RecordForm<V extends ExperienceFormValues> {
  form: UseFormReturn<V>;
  /** Whether a step holds everything visitors need; what it misses is said on its fields. */
  checkStep: (step: StepKey) => boolean;
  /** The step something is wrong on, or null when the work can be kept: a draft may miss things. */
  wrongInDraft: () => StepKey | null;
  /** Puts what the server refused on its fields, and answers the step the first one stands on. */
  showIssues: (issues: readonly WebsiteExperienceIssue[]) => StepKey;
}

/** The lists something can be wrong with as a whole. It is kept at their root, beside what is wrong inside them. */
const LISTS: ReadonlySet<string> = new Set(['components', 'variants']);
const rootOf = (list: string): string => `${list}.root`;
const errorPath = (path: string): string => (LISTS.has(path) ? rootOf(path) : path);
/** What is judged on a list as a whole besides its root: a campaign's goal is met, or not, by its components. */
const JUDGED_ON: Readonly<Record<string, readonly string[]>> = { components: ['goal'] };

/** The editor's form, held to the registry: everything visitors need, unless a draft is being kept. */
export function useRecordForm<V extends ExperienceFormValues>({ registry, initial, schema }: Readonly<Args<V>>): RecordForm<V> {
  const { t } = useTranslation();
  const resolver = useMemo(() => zodResolver(schema(t, { registry, complete: true })) as Resolver<V>, [registry, schema, t]);
  const form = useForm<V>({ defaultValues: initial as DefaultValues<V>, resolver, mode: 'onTouched' });
  const { setError, getValues, clearErrors, getFieldState, subscribe } = form;

  // What was said of a list as a whole was said of how it was: it goes as soon as anything in it changes.
  useEffect(
    () =>
      subscribe({
        formState: { values: true },
        callback: ({ name = '' }) => {
          const list = name.split('.')[0];
          const stale = [rootOf(list), ...(JUDGED_ON[list] ?? [])] as FieldPath<V>[];
          stale.forEach((path) => {
            if (getFieldState(path).error) clearErrors(path);
          });
        },
      }),
    [clearErrors, getFieldState, subscribe],
  );

  const issuesNow = useCallback(
    (complete: boolean): WebsiteExperienceIssue[] => {
      const read = schema(t, { registry, complete }).safeParse(getValues());
      return read.success ? [] : read.error.issues.map(({ path, message }) => ({ path: path.join('.'), message }));
    },
    [getValues, registry, schema, t],
  );

  const showIssues = useCallback(
    (issues: readonly WebsiteExperienceIssue[]): StepKey => {
      issues.forEach(({ path, message }, index) => setError(errorPath(formPath(path)) as FieldPath<V>, { type: 'server', message }, { shouldFocus: index === 0 }));
      return stepOf(issues[0]?.path ?? '');
    },
    [setError],
  );

  const checkStep = useCallback(
    (step: StepKey): boolean => {
      const missing = issuesNow(true).filter(({ path }) => stepOf(path) === step);
      showIssues(missing);
      return missing.length === 0;
    },
    [issuesNow, showIssues],
  );

  const wrongInDraft = useCallback((): StepKey | null => {
    const wrong = issuesNow(false);
    return wrong.length > 0 ? showIssues(wrong) : null;
  }, [issuesNow, showIssues]);

  return { form, checkStep, wrongInDraft, showIssues };
}
