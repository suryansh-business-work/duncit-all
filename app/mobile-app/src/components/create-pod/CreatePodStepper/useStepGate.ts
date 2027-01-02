import { useEffect, useState } from 'react';
import type { FieldErrors } from 'react-hook-form';
import {
  CREATE_POD_SCREENS,
  STEP_GATE_OPEN,
  earliestErrorStep,
  stepGateAfter,
  stepGateCount,
  type CreatePodScreen,
} from '@duncit/utils';

import type { FieldErrorRegistry } from '@/components/Field';
import { screenFieldsFor, screenForField, sendsFreeVenueOffer } from '../create-pod.form';
import type { CreatePodForm, CreatePodFormValues } from '../create-pod.types';

/** The earliest screen holding one of `errors` — where a refused publish sends the host. */
export function firstScreenWithError(
  errors: FieldErrors<CreatePodFormValues>,
  fallback: CreatePodScreen,
  freeVenue = false,
): CreatePodScreen {
  const at = (field: string) => CREATE_POD_SCREENS.indexOf(screenForField(field, freeVenue));
  const target = earliestErrorStep(Object.keys(errors), at, CREATE_POD_SCREENS.indexOf(fallback));
  return CREATE_POD_SCREENS[target] as CreatePodScreen;
}

/**
 * Next's gate (rules in @duncit/utils, shared with mWeb). A refused screen stays
 * put with a notice counting the details left, the first error line scrolls
 * into view after the frame that registers it, and each refusal re-signals.
 */
export function useStepGate(
  form: CreatePodForm,
  screen: CreatePodScreen,
  goTo: (target: CreatePodScreen) => void,
  errors: FieldErrorRegistry,
) {
  const [gate, setGate] = useState(STEP_GATE_OPEN);
  const values = form.getValues();
  const fields = screenFieldsFor(screen, values);
  const index = CREATE_POD_SCREENS.indexOf(screen);
  // Read on every render: React Hook Form only hands this component new errors
  // once it has read them, so the count follows each error as it is fixed.
  const { errors: fieldErrors } = form.formState;
  const count = stepGateCount(
    gate,
    index,
    fields,
    (field) => !!fieldErrors[field as keyof CreatePodFormValues],
  );

  useEffect(() => {
    if (gate.signal === 0) return undefined;
    const frame = requestAnimationFrame(() => errors.showFirst());
    return () => cancelAnimationFrame(frame);
  }, [gate.signal, errors]);

  const settle = (passed: boolean, target: CreatePodScreen) =>
    setGate((now) => stepGateAfter(now, passed, CREATE_POD_SCREENS.indexOf(target)));

  return {
    /** True when the screen passed and the host may move on. */
    check: async () => {
      const passed = await form.trigger(fields);
      settle(passed, screen);
      return passed;
    },
    /** handleSubmit's invalid callback: open the screen that holds the first error. */
    onInvalid: (invalid: FieldErrors<CreatePodFormValues>) => {
      const target = firstScreenWithError(invalid, screen, sendsFreeVenueOffer(values));
      goTo(target);
      settle(false, target);
    },
    count,
    signal: gate.signal,
    show: () => errors.showFirst(),
  };
}
