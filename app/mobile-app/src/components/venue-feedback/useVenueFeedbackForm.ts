import { useCallback, useEffect, useMemo, useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { logs } from '@duncit/logs';
import { makeVenueFeedbackSchema } from '@duncit/forms/schemas';
import { venueFeedbackDefaults, type VenueFeedbackFormValues } from '@duncit/utils';

import type { MyVenueFeedback } from '@/hooks/useVenueFeedback';
import { useTranslation } from '@/hooks/useTranslation';
import { submitVenueFeedback } from '@/services/venue-feedback';
import { fireAndForget } from '@/utils/fire-and-forget';
import { formResolver } from '@/utils/form-resolver';

/**
 * The Duncit feedback form's state: React Hook Form with the Zod schema mWeb
 * uses (@duncit/forms), opened on `firstVisitId` and filled with what the guest
 * already said about a visit. Sending again edits that one feedback.
 */
export function useVenueFeedbackForm(
  data: MyVenueFeedback,
  firstVisitId: string,
  onSaved: () => Promise<unknown>,
) {
  const { t } = useTranslation();
  const schema = useMemo(() => makeVenueFeedbackSchema(t), [t]);
  const { control, handleSubmit, reset, getValues, formState } = useForm<
    VenueFeedbackFormValues,
    unknown,
    VenueFeedbackFormValues
  >({
    resolver: formResolver<VenueFeedbackFormValues>(schema),
    defaultValues: venueFeedbackDefaults(firstVisitId),
  });
  const [sent, setSent] = useState(false);
  const [failure, setFailure] = useState('');

  const startOn = useCallback(
    (experienceId: string) => {
      const given = data.given.find((row) => row.experience_id === experienceId);
      reset(venueFeedbackDefaults(experienceId, given));
    },
    [data, reset],
  );

  // The visit being rated keeps its place when the feedback is read again
  // (after a send); a visit no longer listed falls back to the first one.
  useEffect(() => {
    const current = getValues('experienceId');
    const keep = data.eligible.some((visit) => visit.experience_id === current);
    startOn(keep ? current : firstVisitId);
  }, [data, firstVisitId, getValues, startOn]);

  const experienceId = useWatch({ control, name: 'experienceId' });
  const editing = data.given.some((row) => row.experience_id === experienceId);

  const pick = (id: string) => {
    setSent(false);
    setFailure('');
    startOn(id);
  };

  const submit = handleSubmit(async (values) => {
    setSent(false);
    setFailure('');
    try {
      await submitVenueFeedback(data.venue_id, values);
      setSent(true);
      fireAndForget(onSaved());
    } catch (error) {
      logs.mobileApp.warn('venueFeedback', 'submit', { error, venueId: data.venue_id });
      // Leaving the form on a failure would throw the guest's words away; the
      // server's own reason (a visit outside the window…) is the clearest one.
      const message = error instanceof Error ? error.message : '';
      setFailure(message || t('venueFeedback.form.failed'));
    }
  });

  return {
    control,
    experienceId,
    editing,
    sent,
    failure,
    sending: formState.isSubmitting,
    pick,
    send: () => fireAndForget(submit()),
  };
}

export type VenueFeedbackFormState = ReturnType<typeof useVenueFeedbackForm>;
