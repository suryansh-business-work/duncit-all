import { useState } from 'react';
import { useMutation } from '@apollo/client/react';
import { Alert, Box, Chip, Stack, Typography } from '@mui/material';
import AutoAwesomeIcon from '@mui/icons-material/AutoAwesomeOutlined';
import { useDateFormat } from '@duncit/app-settings';
import { DuncitButton } from '@duncit/buttons';
import { notifySuccess } from '@duncit/dialogs';
import { useSmartAction } from '../../common/useSmartAction';
import { useReputationCopy } from '../copy';
import { ComplaintForm, toComplaintInput, type ComplaintValues } from '../forms/complaint';
import { SUGGEST_RESOLUTION, UPDATE_COMPLAINT, type OwnerFeedback } from '../reputation.documents';

interface Props {
  venueId: string;
  feedbackId: string;
  complaint: NonNullable<OwnerFeedback['complaint']>;
  ai: boolean;
}

/** A complaint opened from low feedback: its status, its notes, the form to move it on, and AI next steps. */
export default function ComplaintPanel({ venueId, feedbackId, complaint, ai }: Readonly<Props>) {
  const { t } = useReputationCopy();
  const { formatDateTime } = useDateFormat({ timeZoneAware: true });
  const [update] = useMutation(UPDATE_COMPLAINT, { refetchQueries: ['VenueReputationDashboard'] });
  const [suggest] = useMutation(SUGGEST_RESOLUTION);
  const saving = useSmartAction(t, 'venueReputation.common.failed', 'reputation.complaint');
  const asking = useSmartAction(t, 'venueReputation.common.failed', 'reputation.complaint.suggest');
  const [suggestion, setSuggestion] = useState('');
  const save = async (values: ComplaintValues) => {
    const done = await saving.run(() => update({ variables: { venue_id: venueId, feedback_id: feedbackId, input: toComplaintInput(values) } }));
    if (done) notifySuccess(t('venueReputation.feedback.updated'));
  };
  const ask = async () => {
    const text = await asking.run(async () => (await suggest({ variables: { venue_id: venueId, feedback_id: feedbackId } })).data?.suggestVenueComplaintResolution);
    if (text) setSuggestion(text);
  };
  const error = saving.error || asking.error;
  return (
    <Box sx={{ p: 1.5, borderRadius: 2, border: 1, borderColor: 'divider' }} data-testid="reputation-complaint">
      <Stack spacing={1.5}>
        <Stack direction="row" sx={{ alignItems: 'center', gap: 1 }}>
          <Typography variant="subtitle2" component="h5">
            {t('venueReputation.feedback.complaint')}
          </Typography>
          <Chip size="small" color={complaint.status === 'RESOLVED' ? 'success' : 'warning'} label={t(`venueReputation.feedback.complaintStatus.${complaint.status}`)} />
        </Stack>
        {complaint.notes.length > 0 ? (
          <Stack spacing={0.5} data-testid="reputation-complaint-notes">
            <Typography variant="caption" sx={{ color: 'text.secondary' }}>
              {t('venueReputation.feedback.notes')}
            </Typography>
            {complaint.notes.map((note) => (
              <Typography key={`${note.at}-${note.text}`} variant="body2">
                {[note.text, note.by, note.at ? formatDateTime(note.at) : ''].filter(Boolean).join(' · ')}
              </Typography>
            ))}
          </Stack>
        ) : null}
        <ComplaintForm key={complaint.notes.length} status={complaint.status} assignee={complaint.assignee} onSubmit={save} />
        {ai ? (
          <DuncitButton size="small" variant="outlined" startIcon={<AutoAwesomeIcon />} disabled={asking.busy} onClick={ask} sx={{ alignSelf: 'flex-start' }} data-testid="reputation-complaint-suggest">
            {t('venueReputation.feedback.suggest')}
          </DuncitButton>
        ) : null}
        {suggestion ? (
          <Stack spacing={0.5} data-testid="reputation-complaint-suggestion">
            <Typography variant="caption" sx={{ color: 'text.secondary' }}>
              {t('venueReputation.feedback.suggestion')}
            </Typography>
            <Typography variant="body2" sx={{ whiteSpace: 'pre-line' }}>
              {suggestion}
            </Typography>
            <Typography variant="caption" sx={{ color: 'text.secondary' }}>
              {t('venueReputation.overview.aiNote')}
            </Typography>
          </Stack>
        ) : null}
        {error ? (
          <Alert severity="error" role="alert" data-testid="reputation-complaint-error">
            {error}
          </Alert>
        ) : null}
      </Stack>
    </Box>
  );
}
