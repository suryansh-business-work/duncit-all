import { useState } from 'react';
import { useMutation } from '@apollo/client/react';
import { logs } from '@duncit/logs';
import { firstGraphQLError, toVenueFeedbackInput, type VenueFeedbackFormValues } from '@duncit/utils';
import { useTranslation } from '../../i18n/useTranslation';
import { SUBMIT_VENUE_FEEDBACK, type SubmitVenueFeedbackData, type SubmitVenueFeedbackVars } from './queries';

/**
 * Sending Duncit feedback on a visit. A second send on the same visit edits
 * the first (the server keeps one per person per visit). A refusal shows the
 * server's own reason; anything else the plain "not sent" line.
 * Native twin: the Duncit app's venue feedback screen.
 */
export function useSubmitVenueFeedback(venueId: string, onSent: () => void) {
  const { t } = useTranslation();
  const [send, { loading: submitting }] = useMutation<SubmitVenueFeedbackData, SubmitVenueFeedbackVars>(SUBMIT_VENUE_FEEDBACK);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  const submit = async (values: VenueFeedbackFormValues) => {
    setError(null);
    setSent(false);
    try {
      await send({ variables: { input: toVenueFeedbackInput(venueId, values) } });
      setSent(true);
      onSent();
    } catch (submitError) {
      logs.mWeb.warn('venueFeedback', 'submit', { error: submitError, venueId });
      setError(firstGraphQLError(submitError)?.message || t('venueFeedback.form.failed'));
    }
  };

  const reset = () => {
    setError(null);
    setSent(false);
  };

  return { submit, submitting, error, sent, clearError: () => setError(null), reset };
}
