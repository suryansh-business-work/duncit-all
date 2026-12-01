import { useState } from 'react';
import type { UseFormHandleSubmit, UseFormReset } from 'react-hook-form';

import type { LeadFormValues } from '@/features/leads/editor/values';
import { useTranslation } from '@/hooks/useTranslation';
import { haptics } from '@/services/haptics';
import { errorMessage } from '@/utils/errors';

type SubmitAction = (values: LeadFormValues) => Promise<void>;

/** Which save is running: the form's Save, or Save and continue. */
export type SavingAction = 'save' | 'continue';

/**
 * The lead form's two saves, as the portal's useLeadFormSubmit: Save hands the
 * values on; Save and continue also re-bases the form on them, so old errors
 * clear while the person keeps editing. A refused save keeps every value and
 * shows the server's message.
 */
export function useLeadFormSubmit(
  form: {
    handleSubmit: UseFormHandleSubmit<LeadFormValues, LeadFormValues>;
    reset: UseFormReset<LeadFormValues>;
  },
  onSubmit: SubmitAction,
  onSubmitAndContinue: SubmitAction,
) {
  const { t } = useTranslation();
  const [status, setStatus] = useState<string | null>(null);
  const [saving, setSaving] = useState<SavingAction | null>(null);

  const run = (which: SavingAction, action: SubmitAction) =>
    form.handleSubmit(async (values) => {
      setStatus(null);
      setSaving(which);
      try {
        await action(values);
        haptics.success();
        if (which === 'continue') form.reset(values);
      } catch (err) {
        haptics.error();
        setStatus(errorMessage(err, t('crmApp.common.saveFailed')));
      } finally {
        setSaving(null);
      }
    });

  return {
    status,
    saving,
    save: run('save', onSubmit),
    saveAndContinue: run('continue', onSubmitAndContinue),
  };
}
