import {
  MODERATION_FIELD_MAP,
  STEP_TITLE_KEYS,
  buildCreatePodInput,
  buildModerationInput,
  stepForField,
} from '../create-pod.form';
import type { SubmitErrorHandler } from 'react-hook-form';

import type { CreatePodFormValues, PodModerationViolation } from '../create-pod.types';
import type { BlockedViolation } from '../ModerationBlockedDialog';
import type { CreatePodStepperProps } from './types';
import type { CreatePodFormState } from './useCreatePodForm';

type StepperSubmitArgs = Pick<CreatePodStepperProps, 'clubAdmin' | 'onModerate' | 'onPublish'> & {
  state: CreatePodFormState;
  /** A publish refused by the schema: opens the step holding the first error. */
  onInvalid?: SubmitErrorHandler<CreatePodFormValues>;
};

/** The stepper's end-of-flow handlers: moderation preflight, publish, the Club
 * Admin's draft save and the jump back to a flagged step. */
export function buildStepperSubmit({
  clubAdmin,
  onModerate,
  onPublish,
  state,
  onInvalid,
}: StepperSubmitArgs) {
  const { t, form, step, setStep, setBusy, setError, setBlocked, hosts, persist, autosave } = state;

  // Map each flagged violation to its form field + step, set an inline error, and
  // jump to the first offending step so the host can fix it.
  const applyModeration = (violations: PodModerationViolation[]) => {
    const mapped = violations.map((violation, index) => {
      const formField = MODERATION_FIELD_MAP[violation.field] ?? 'pod_title';
      const stepIndex = stepForField(formField);
      form.setError(formField, { type: 'moderation', message: violation.message });
      return {
        id: `${violation.field}-${violation.type}-${index}`,
        message: violation.message,
        type: violation.type,
        stepIndex,
        // stepIndex is always in range; noUncheckedIndexedAccess still widens it to string | undefined.
        stepTitle: t(STEP_TITLE_KEYS[stepIndex] as string), // NOSONAR — S4325: Sonar's tsconfig lacks noUncheckedIndexedAccess
      };
    });
    setBlocked(mapped);
    // applyModeration only runs when there is ≥1 violation, so mapped[0] is present.
    setStep((mapped[0] as BlockedViolation).stepIndex);
  };

  // The one write at the end of the stepper: the club-admin mutation with the
  // assigned hosts, or the host's draft persisted and published.
  const publishValues = async (values: CreatePodFormValues) => {
    if (clubAdmin) {
      await clubAdmin.submit(
        buildCreatePodInput(values),
        hosts.map((host) => host.user_id),
      );
      return;
    }
    // Let any autosave still out land first, so none can arrive after the
    // publish and bring the draft back; then write the form as published.
    await autosave.flush();
    const id = await persist(step);
    autosave.markSaved();
    // A Smart Incentive the host could not see (the programme is not known to
    // be on) is published switched off, never as the draft or copy held it.
    await onPublish(id, buildCreatePodInput(values, { smartIncentiveOn: state.smartIncentiveOn }));
    autosave.stop();
  };

  /**
   * The Club Admin's "Save draft": the pod is written inactive and nothing is
   * published, so the AI content check is skipped — the portals skip it too,
   * and the server still refuses content that breaks the rules.
   */
  const saveDraft = form.handleSubmit(async (values) => {
    if (!clubAdmin) return;
    setBusy(true);
    setError('');
    try {
      await clubAdmin.submit(
        buildCreatePodInput(values),
        hosts.map((host) => host.user_id),
        { draft: true },
      );
    } catch (e: unknown) {
      setError((e as Error)?.message ?? '');
    } finally {
      setBusy(false);
    }
  });

  const submit = form.handleSubmit(async (values) => {
    setBusy(true);
    setError('');
    try {
      const moderation = await onModerate(buildModerationInput(values));
      if (!moderation.allowed) {
        applyModeration(moderation.violations);
        return;
      }
      await publishValues(values);
    } catch (e) {
      // Two pods may share a title — the server gives the second one a link of
      // its own — so nothing here is the title's fault any more. Whatever did
      // fail is shown as written, not pinned to a field it may not belong to.
      setError(e instanceof Error ? e.message : t('mweb.createPod.createFailed'));
    } finally {
      setBusy(false);
    }
  }, onInvalid);

  const jumpToStep = (target: number) => {
    setBlocked([]);
    setStep(target);
  };

  // The last step's button: the host's Create Pod, or the Club Admin's own words.
  let submitLabel = state.busy ? t('mweb.createPod.creating') : t('mweb.createPod.createPod');
  if (clubAdmin) submitLabel = state.busy ? clubAdmin.busyLabel : clubAdmin.submitLabel;

  return { saveDraft, submit, jumpToStep, submitLabel };
}
