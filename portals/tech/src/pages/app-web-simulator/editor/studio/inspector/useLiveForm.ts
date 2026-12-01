import { useEffect, useMemo, useRef } from 'react';
import { useForm, type Resolver } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useTranslation } from '@duncit/app-settings';
import { patchOf, schemaOf, valuesOf, type Field, type FieldValues } from './fields';

/**
 * A form with no Save button: what is valid is written as it is typed. When the
 * thing changes some other way (a drag, undo), the form takes its new values,
 * unless what it holds already means the same: a field is never rewritten under
 * the person typing in it.
 */
export function useLiveForm<I>(fields: readonly Field<I>[], item: I, onChange: (patch: Partial<I>) => void) {
  const { t } = useTranslation();
  const schema = useMemo(() => schemaOf(fields, t), [fields, t]);
  const values = useMemo(() => valuesOf(fields, item), [fields, item]);
  const form = useForm<FieldValues>({
    defaultValues: values,
    resolver: zodResolver(schema) as unknown as Resolver<FieldValues>,
    mode: 'onChange',
  });
  const { getValues, reset, subscribe } = form;
  const latest = useRef({ fields, item, schema, values, onChange });
  latest.current = { fields, item, schema, values, onChange };
  const meaning = JSON.stringify(values);

  useEffect(() => {
    const held = latest.current.schema.safeParse(getValues());
    if (JSON.stringify(held.data) !== meaning) reset(latest.current.values);
  }, [getValues, meaning, reset]);

  useEffect(
    () =>
      subscribe({
        formState: { values: true },
        callback: ({ values: raw }) => {
          const parsed = latest.current.schema.safeParse(raw);
          if (!parsed.success) return;
          const patch = patchOf(latest.current.fields, latest.current.item, parsed.data as FieldValues);
          if (patch) latest.current.onChange(patch);
        },
      }),
    [subscribe],
  );

  return form;
}
