import { useState } from 'react';
import { Alert, Stack } from '@mui/material';
import type { MyVenueFeedbackData } from './queries';
import { useSubmitVenueFeedback } from './useSubmitVenueFeedback';
import { VenueFeedbackForm, venueFeedbackDefaults } from './venue-feedback-form';
import VisitPicker from './VisitPicker';
import { useTranslation } from '../../i18n/useTranslation';

interface Props {
  venueId: string;
  /** What the person may rate here; `eligible` holds at least one visit. */
  mine: MyVenueFeedbackData['myVenueFeedback'];
  /** Re-reads what was given once a send lands. */
  onSent: () => void;
}

/**
 * The visit, then the form for it. Picking a visit already rated opens the
 * form on what was said, and sending again updates it. The form is keyed by
 * the visit so its values start over with each pick.
 */
export default function FeedbackVisitForm({ venueId, mine, onSent }: Readonly<Props>) {
  const { t } = useTranslation();
  const [picked, setPicked] = useState(mine.eligible[0].experience_id);
  const sending = useSubmitVenueFeedback(venueId, onSent);
  const given = mine.given.find((row) => row.experience_id === picked) ?? null;

  const pick = (experienceId: string) => {
    sending.reset();
    setPicked(experienceId);
  };

  return (
    <Stack spacing={2.5}>
      {sending.sent && (
        <Alert severity="success" role="status" data-testid="venue-feedback-sent">
          {t('venueFeedback.form.sent')}
        </Alert>
      )}
      <VisitPicker visits={mine.eligible} value={picked} onChange={pick} />
      <VenueFeedbackForm
        key={picked}
        defaultValues={venueFeedbackDefaults(picked, given)}
        categories={mine.categories}
        editing={!!given}
        submitting={sending.submitting}
        error={sending.error}
        onDismissError={sending.clearError}
        onSubmit={sending.submit}
      />
    </Stack>
  );
}
