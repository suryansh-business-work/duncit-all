import type { BlockedViolation } from '@duncit/ui';
import type { Translate } from '../../../../i18n/fallback';
import { MODERATION_FIELD_MAP, STEP_TITLE_KEYS, stepForField } from '../create-pod.form';
import type { CreatePodForm, PodModerationViolation } from '../create-pod.types';

/** Each flagged violation pinned to its form field (an inline error there) and
 * its step, for the blocked dialog's "Fix in …" jumps. The first one's step is
 * where the stepper goes. */
export function applyModerationViolations(
  form: CreatePodForm,
  violations: readonly PodModerationViolation[],
  t: Translate,
): BlockedViolation[] {
  return violations.map((violation, index) => {
    const formField = MODERATION_FIELD_MAP[violation.field] ?? 'pod_title';
    const stepIndex = stepForField(formField);
    form.setError(formField, { type: 'moderation', message: violation.message });
    return {
      id: `${violation.field}-${violation.type}-${index}`,
      message: violation.message,
      type: violation.type,
      stepIndex,
      stepTitle: t(STEP_TITLE_KEYS[stepIndex]),
    };
  });
}
