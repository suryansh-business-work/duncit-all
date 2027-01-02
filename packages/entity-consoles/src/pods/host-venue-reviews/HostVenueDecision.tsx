import { useState } from 'react';
import { Alert, Button, Stack, Typography } from '@mui/material';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import GavelIcon from '@mui/icons-material/Gavel';
import { useTranslation } from '@duncit/shell';
import SectionCard from '../../venues/detail/SectionCard';
import { fmtWhen } from '../monitoring/queries';
import HostVenueRejectForm from './HostVenueRejectForm';
import type { HostVenueReview } from './queries';
import { statusLabels } from './values';

interface Props {
  review: HostVenueReview;
  busy: boolean;
  onDecide: (approve: boolean, reasons: string[], note: string | null) => void;
}

/**
 * Approve puts the pod on sale; reject sends the host the reason. A request is
 * decided once — afterwards this card only says who decided what.
 */
export default function HostVenueDecision({ review, busy, onDecide }: Readonly<Props>) {
  const { t } = useTranslation();
  const [rejecting, setRejecting] = useState(false);
  const status = review.row.review_status;

  return (
    <SectionCard icon={<GavelIcon color="primary" />} title={t('admin.hostVenueReviews.decision')}>
      {status === 'PENDING' ? (
        <Stack spacing={1.5}>
          <Typography variant="body2">{t('admin.hostVenueReviews.decisionHelp')}</Typography>
          {rejecting ? (
            <HostVenueRejectForm
              busy={busy}
              onCancel={() => setRejecting(false)}
              onSend={(reasons, note) => onDecide(false, reasons, note)}
            />
          ) : (
            <Stack direction="row" spacing={1}>
              <Button variant="contained" startIcon={<CheckCircleIcon />} disabled={busy} onClick={() => onDecide(true, [], null)}>
                {t('admin.hostVenueReviews.approve')}
              </Button>
              <Button variant="outlined" color="error" disabled={busy} onClick={() => setRejecting(true)}>
                {t('admin.hostVenueReviews.reject')}
              </Button>
            </Stack>
          )}
        </Stack>
      ) : (
        <Alert severity={status === 'APPROVED' ? 'success' : 'error'}>
          {t('admin.hostVenueReviews.decidedBy', {
            vars: {
              status: statusLabels(t)[status],
              name: review.decided_by_name || '—',
              when: fmtWhen(review.decided_at),
            },
          })}
          {review.rejection_reason ? <Typography variant="body2">{review.rejection_reason}</Typography> : null}
        </Alert>
      )}
    </SectionCard>
  );
}
