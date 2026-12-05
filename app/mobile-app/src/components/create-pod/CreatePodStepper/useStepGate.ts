import { useEffect, useState } from 'react';
import type { FieldErrors } from 'react-hook-form';
import {
  STEP_GATE_OPEN,
  clampCreatePodStep,
  earliestErrorStep,
  stepGateAfter,
  stepGateCount,
} from '@duncit/utils';

import type { FieldErrorRegistry } from '@/components/Field';
import { stepFieldsFor, stepForField } from '../create-pod.form';
import type { CreatePodForm, CreatePodFormValues } from '../create-pod.types';

const stepOf = (field: string) => stepForField(field as keyof CreatePodFormValues);

/** The earliest step holding one of `errors` — where a refused publish sends the host. */
export const firstStepWithError = (
  errors: FieldErrors<CreatePodFormValues>,
  fallback: number,
): number => earliestErrorStep(Object.keys(errors), stepOf, fallback);

/**
 * Next's gate (rules in @duncit/utils, shared with mWeb). A refused step stays
 * put with a notice counting the details left, the first error line scrolls
 * into view after the frame that registers it, and each refusal re-signals.
 */
export function useStepGate(
  form: CreatePodForm,
  step: number,
  goTo: (target: number) => void,
  errors: FieldErrorRegistry,
) {
  const [gate, setGate] = useState(STEP_GATE_OPEN);
  const fields = stepFieldsFor(step, form.getValues());
  // Read on every render: React Hook Form only hands this component new errors
  // once it has read them, so the count follows each error as it is fixed.
  const { errors: fieldErrors } = form.formState;
  const count = stepGateCount(
    gate,
    step,
    fields,
    (field) => !!fieldErrors[field as keyof CreatePodFormValues],
  );

  useEffect(() => {
    if (gate.signal === 0) return undefined;
    const frame = requestAnimationFrame(() => errors.showFirst());
    return () => cancelAnimationFrame(frame);
  }, [gate.signal, errors]);

  const settle = (passed: boolean, target: number) =>
    setGate((now) => stepGateAfter(now, passed, target));

  return {
    next: async () => {
      const passed = await form.trigger(fields);
      settle(passed, step);
      if (passed) goTo(clampCreatePodStep(step + 1));
    },
    /** handleSubmit's invalid callback: open the step that holds the first error. */
    onInvalid: (invalid: FieldErrors<CreatePodFormValues>) => {
      const target = firstStepWithError(invalid, step);
      goTo(target);
      settle(false, target);
    },
    count,
    signal: gate.signal,
    show: () => errors.showFirst(),
  };
}
