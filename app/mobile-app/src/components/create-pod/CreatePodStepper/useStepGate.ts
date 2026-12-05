import { useEffect, useState } from 'react';
import type { FieldErrors } from 'react-hook-form';
import { clampCreatePodStep } from '@duncit/utils';

import type { FieldErrorRegistry } from '@/components/Field';
import { stepFieldsFor, stepForField } from '../create-pod.form';
import type { CreatePodForm, CreatePodFormValues } from '../create-pod.types';

/** The earliest step holding one of `errors` — where a refused publish sends the host. */
export const firstStepWithError = (
  errors: FieldErrors<CreatePodFormValues>,
  fallback: number,
): number => {
  const steps = Object.keys(errors).map((field) =>
    stepForField(field as keyof CreatePodFormValues),
  );
  return steps.length > 0 ? Math.min(...steps) : fallback;
};

/**
 * Next's gate. A step whose fields fail does not just stay put: the footer
 * says how many details need attention (counting down live as each is fixed),
 * the first one scrolls into view, and pressing Next again nudges the notice.
 * A publish refused by a field on an earlier step (a stale draft) opens that
 * step the same way. mWeb twin: CreatePodStepper/useStepGate.
 */
export function useStepGate(
  form: CreatePodForm,
  step: number,
  goTo: (target: number) => void,
  errors: FieldErrorRegistry,
) {
  const [blockedStep, setBlockedStep] = useState<number | null>(null);
  const [signal, setSignal] = useState(0);
  const fields = stepFieldsFor(step, form.getValues());
  // Read on every render: React Hook Form only hands this component new errors
  // once it has read them, so the count follows each error as it is fixed.
  const { errors: fieldErrors } = form.formState;
  const count = blockedStep === step ? fields.filter((field) => fieldErrors[field]).length : 0;

  useEffect(() => {
    if (signal === 0) return undefined;
    // After the frame that draws (and registers) the new error lines.
    const frame = requestAnimationFrame(() => errors.showFirst());
    return () => cancelAnimationFrame(frame);
  }, [signal, errors]);

  const block = (target: number) => {
    setBlockedStep(target);
    setSignal((value) => value + 1);
  };

  const next = async () => {
    if (await form.trigger(fields)) {
      setBlockedStep(null);
      goTo(clampCreatePodStep(step + 1));
      return;
    }
    block(step);
  };

  /** handleSubmit's invalid callback: open the step that holds the first error. */
  const onInvalid = (invalid: FieldErrors<CreatePodFormValues>) => {
    const target = firstStepWithError(invalid, step);
    goTo(target);
    block(target);
  };

  return { next, onInvalid, count, signal, show: () => errors.showFirst() };
}
