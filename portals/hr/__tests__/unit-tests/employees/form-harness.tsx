import type { ReactNode } from 'react';
import { FormProvider, useForm, useWatch, type FieldValues } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import type { z } from 'zod';

interface Props {
  defaultValues: FieldValues;
  /** Optional rules, so a field's error message can be shown. */
  schema?: z.ZodType<FieldValues, FieldValues>;
  onValid?: (values: FieldValues) => void;
  children: ReactNode;
}

/** What the form holds right now, as JSON, so a spec reads the value a field wrote. */
function Values() {
  const values = useWatch();
  return <output data-testid="form-values">{JSON.stringify(values)}</output>;
}

/**
 * Hosts an HR field group the way its forms do: inside a react-hook-form
 * FormProvider (the groups read the form from context), with a submit button
 * that runs the optional schema and the current values printed for the spec.
 */
export function FormHarness({ defaultValues, schema, onValid = () => undefined, children }: Readonly<Props>) {
  const methods = useForm<FieldValues>({ defaultValues, resolver: schema ? zodResolver(schema) : undefined });
  return (
    <FormProvider {...methods}>
      <form noValidate onSubmit={methods.handleSubmit(onValid)}>
        {children}
        <button type="submit">check</button>
      </form>
      <Values />
    </FormProvider>
  );
}

/** The form's current values, parsed from the harness output. */
export const formValues = (element: HTMLElement): Record<string, unknown> => JSON.parse(element.textContent ?? '{}') as Record<string, unknown>;
