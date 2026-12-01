import type { FieldValues, Path, UseFormGetValues, UseFormSetError } from 'react-hook-form';
import { firstGraphQLError } from '@duncit/utils';
import { placeOf, type FieldPlaces } from './field-place';
import { useOpenStep } from './useWizardStep';

interface Args<V extends FieldValues> {
  getValues: UseFormGetValues<V>;
  setError: UseFormSetError<V>;
  /** The step the message is written on. */
  contentStep: string;
  /** What the server calls otherwise than the form does, or what stands on another step. */
  places?: (values: V) => FieldPlaces;
}

/** Puts what the server refuses on the field it is about, and opens the step that field stands on. What is about no field of the form is left to the foot of the page. */
export function useServerRefusal<V extends FieldValues>({ getValues, setError, contentStep, places }: Readonly<Args<V>>) {
  const openStep = useOpenStep();
  return (failure: unknown, message: string) => {
    const values = getValues();
    const place = placeOf(firstGraphQLError(failure)?.extensions?.field, values, places?.(values) ?? {}, contentStep);
    if (!place) return;
    setError(place.field as Path<V>, { type: 'server', message }, { shouldFocus: true });
    openStep(place.step);
  };
}
