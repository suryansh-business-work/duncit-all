import { useEffect, useState } from 'react';
import type { FieldErrors } from 'react-hook-form';
import { STEP_GATE_OPEN, clampCreatePodStep, earliestErrorStep, stepGateAfter, stepGateCount } from '@duncit/utils';
import { showFirstError as showError } from '../../../../utils/showFirstError';
import { stepFieldsFor, stepForField } from '../create-pod.form';
import type { CreatePodForm, CreatePodFormValues } from '../create-pod.types';

const STEPPER = ['[data-testid="create-pod-stepper"]'];

/** Brings the first field the step is drawing an error on into view, focused. */
export const showFirstError = (root: ParentNode = document): boolean => showError(STEPPER, root);

const stepOf = (field: string) => stepForField(field as keyof CreatePodFormValues);

/** The earliest step holding one of `errors` — where a refused publish sends the host. */
export const firstStepWithError = (errors: FieldErrors<CreatePodFormValues>, fallback: number): number =>
  earliestErrorStep(Object.keys(errors), stepOf, fallback);

/**
 * Next's gate (rules in @duncit/utils, shared with native). A refused step
 * stays put with a notice counting the details left; after the paint that
 * draws the errors, the first one scrolls into view and takes focus; each
 * refusal re-signals so pressing Next again nudges the notice.
 */
export function useStepGate(form: CreatePodForm, step: number, goTo: (target: number) => void) {
  const [gate, setGate] = useState(STEP_GATE_OPEN);
  const fields = stepFieldsFor(step, form.getValues());
  // Read on every render: React Hook Form only hands this component new errors
  // once it has read them, so the count follows each error as it is fixed.
  const { errors } = form.formState;
  const count = stepGateCount(gate, step, fields, (field) => Boolean(errors[field as keyof CreatePodFormValues]));

  useEffect(() => {
    if (gate.signal === 0) return undefined;
    const frame = requestAnimationFrame(() => showFirstError());
    return () => cancelAnimationFrame(frame);
  }, [gate.signal]);

  /** A refused Next on this step, or a refused publish opening the step that failed. */
  const refuse = (target: number) => setGate((now) => stepGateAfter(now, false, target));

  const next = async () => {
    if (!(await form.trigger(fields))) {
      refuse(step);
      return;
    }
    setGate((now) => stepGateAfter(now, true, step));
    goTo(clampCreatePodStep(step + 1));
  };

  /** handleSubmit's invalid callback: open the step that holds the first error. */
  const onInvalid = (invalid: FieldErrors<CreatePodFormValues>) => {
    const target = firstStepWithError(invalid, step);
    goTo(target);
    refuse(target);
  };

  return { next, onInvalid, count, signal: gate.signal, show: () => showFirstError() };
}
