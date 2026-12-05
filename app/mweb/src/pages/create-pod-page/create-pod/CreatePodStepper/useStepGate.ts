import { useEffect, useState } from 'react';
import type { FieldErrors } from 'react-hook-form';
import { clampCreatePodStep } from '@duncit/utils';
import { stepFieldsFor, stepForField } from '../create-pod.form';
import type { CreatePodForm, CreatePodFormValues } from '../create-pod.types';

/** What a field drawing an error looks like in the page: MUI's error class, or
 * an input marked invalid. DOM order is reading order, so the first is the one
 * nearest the top of the step. */
const ERROR_SELECTOR = '[aria-invalid="true"], .Mui-error';
const FOCUSABLE = 'input, textarea, select, button, [role="combobox"], [tabindex]:not([tabindex="-1"])';

/** Brings the first field drawing an error into view and puts focus on it (or on
 * its control), so the host lands where the fix is. */
export function showFirstError(root: ParentNode = document): boolean {
  const target = root.querySelector<HTMLElement>(`[data-testid="create-pod-stepper"] ${ERROR_SELECTOR}`);
  if (!target) return false;
  const reduce = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  target.scrollIntoView({ block: 'center', behavior: reduce ? 'auto' : 'smooth' });
  const control = target.matches(FOCUSABLE)
    ? target
    : (target.closest('.MuiFormControl-root, [role="group"], [role="radiogroup"]')?.querySelector<HTMLElement>(FOCUSABLE) ?? null);
  control?.focus({ preventScroll: true });
  return true;
}

/** The earliest step holding one of `errors` — where a refused publish sends the host. */
export const firstStepWithError = (errors: FieldErrors<CreatePodFormValues>, fallback: number): number => {
  const steps = Object.keys(errors).map((field) => stepForField(field as keyof CreatePodFormValues));
  return steps.length > 0 ? Math.min(...steps) : fallback;
};

/**
 * Next's gate. A step whose fields fail does not just stay put: the footer
 * says how many details need attention (counting down live as each is fixed),
 * the first one scrolls into view and takes focus, and pressing Next again
 * nudges the notice. A publish refused by a field on an earlier step (a stale
 * draft) opens that step the same way. Native twin: useStepGate.
 */
export function useStepGate(form: CreatePodForm, step: number, goTo: (target: number) => void) {
  const [blockedStep, setBlockedStep] = useState<number | null>(null);
  const [signal, setSignal] = useState(0);
  const fields = stepFieldsFor(step, form.getValues());
  // Read on every render: React Hook Form only hands this component new errors
  // once it has read them, so the count follows each error as it is fixed.
  const { errors } = form.formState;
  const count = blockedStep === step ? fields.filter((field) => errors[field]).length : 0;

  useEffect(() => {
    if (signal === 0) return undefined;
    // After the paint that draws the new errors.
    const frame = requestAnimationFrame(() => showFirstError());
    return () => cancelAnimationFrame(frame);
  }, [signal]);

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

  return { next, onInvalid, count, signal, show: () => showFirstError() };
}
