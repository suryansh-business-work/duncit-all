import { useEffect, useState } from 'react';
import type { FieldErrors } from 'react-hook-form';
import {
  CREATE_POD_SCREENS,
  STEP_GATE_OPEN,
  createPodScreenFields,
  createPodScreenForField,
  earliestErrorStep,
  stepGateAfter,
  stepGateCount,
  type CreatePodScreen,
} from '@duncit/utils';
import { showFirstError as showError } from '../../../../utils/showFirstError';
import { isFreePodType, offersFreeVenue, type CreatePodForm, type CreatePodFormValues } from '../create-pod.types';

const STEPPER = ['[data-testid="create-pod-stepper"]'];

/** Brings the first field the screen is drawing an error on into view, focused. */
export const showFirstError = (root: ParentNode = document): boolean => showError(STEPPER, root);

/** The earliest screen holding one of `errors` — where a refused publish sends the host. */
export function firstScreenWithError(
  errors: FieldErrors<CreatePodFormValues>,
  fallback: CreatePodScreen,
  freeVenue = false,
): CreatePodScreen {
  const at = (field: string) => CREATE_POD_SCREENS.indexOf(createPodScreenForField(field, freeVenue));
  const target = earliestErrorStep(Object.keys(errors), at, CREATE_POD_SCREENS.indexOf(fallback));
  return CREATE_POD_SCREENS[target] as CreatePodScreen;
}

/**
 * Next's gate (rules in @duncit/utils, shared with native). A refused screen
 * stays put with a notice counting the details left; after the paint that
 * draws the errors, the first one scrolls into view and takes focus; each
 * refusal re-signals so pressing Next again nudges the notice.
 */
export function useStepGate(form: CreatePodForm, screen: CreatePodScreen, goTo: (target: CreatePodScreen) => void) {
  const [gate, setGate] = useState(STEP_GATE_OPEN);
  const values = form.getValues();
  const freeVenue = offersFreeVenue(values);
  const fields = createPodScreenFields(screen, {
    venue: freeVenue,
    pod: isFreePodType(values.pod_type),
  }) as (keyof CreatePodFormValues)[];
  const index = CREATE_POD_SCREENS.indexOf(screen);
  // Read on every render: React Hook Form only hands this component new errors
  // once it has read them, so the count follows each error as it is fixed.
  const { errors } = form.formState;
  const count = stepGateCount(gate, index, fields, (field) => Boolean(errors[field as keyof CreatePodFormValues]));

  useEffect(() => {
    if (gate.signal === 0) return undefined;
    const frame = requestAnimationFrame(() => showFirstError());
    return () => cancelAnimationFrame(frame);
  }, [gate.signal]);

  /** A refused Next on this screen, or a refused publish opening the screen that failed. */
  const refuse = (target: CreatePodScreen) =>
    setGate((now) => stepGateAfter(now, false, CREATE_POD_SCREENS.indexOf(target)));

  /** True when the screen passed and the host may move on. */
  const check = async () => {
    const passed = await form.trigger(fields);
    if (passed) setGate((now) => stepGateAfter(now, true, index));
    else refuse(screen);
    return passed;
  };

  /** handleSubmit's invalid callback: open the screen that holds the first error. */
  const onInvalid = (invalid: FieldErrors<CreatePodFormValues>) => {
    const target = firstScreenWithError(invalid, screen, freeVenue);
    goTo(target);
    refuse(target);
  };

  return { check, onInvalid, count, signal: gate.signal, show: () => showFirstError() };
}
