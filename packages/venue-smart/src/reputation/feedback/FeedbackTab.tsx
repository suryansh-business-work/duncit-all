import { useState } from 'react';
import { useQuery } from '@apollo/client/react';
import { MenuItem, Stack, TextField, Typography } from '@mui/material';
import type { VenueComplaintStatus } from '@duncit/gql-types';
import { DuncitButton } from '@duncit/buttons';
import { useReread } from '../../common/host';
import LoadState from '../../common/LoadState';
import { useReputationCopy } from '../copy';
import { OWNER_FEEDBACK } from '../reputation.documents';
import { COMPLAINT_STATUSES, STAR_FILTERS } from '../reputation.rules';
import type { SectionProps } from '../section.types';
import FeedbackCard from './FeedbackCard';

/** Duncit feedback on the venue, newest first, 20 a page, by stars or complaint status. */
export default function FeedbackTab({ venueId, ai }: Readonly<SectionProps>) {
  const { t } = useReputationCopy();
  const reread = useReread();
  const [rating, setRating] = useState('');
  const [complaint, setComplaint] = useState<VenueComplaintStatus | ''>('');
  const [page, setPage] = useState(1);
  const variables = { venue_id: venueId, rating: rating ? Number(rating) : null, complaint: complaint || null, page };
  const { data, error, refetch } = useQuery(OWNER_FEEDBACK, { variables });
  const list = data?.venueOwnerFeedback;
  const pages = list ? Math.max(1, Math.ceil(list.total / list.page_size)) : 1;
  return (
    <Stack spacing={2} data-testid="reputation-feedback">
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
        <TextField select size="small" label={t('venueReputation.feedback.rating')} value={rating} onChange={(event) => { setRating(event.target.value); setPage(1); }} sx={{ minWidth: 160 }}>
          <MenuItem value="">{t('venueReputation.feedback.allRatings')}</MenuItem>
          {STAR_FILTERS.map((stars) => (
            <MenuItem key={stars} value={stars}>
              {t('venueReputation.common.stars', { vars: { count: stars } })}
            </MenuItem>
          ))}
        </TextField>
        <TextField select size="small" label={t('venueReputation.feedback.complaint')} value={complaint} onChange={(event) => { setComplaint(event.target.value as VenueComplaintStatus | ''); setPage(1); }} sx={{ minWidth: 180 }}>
          <MenuItem value="">{t('venueReputation.feedback.allFeedback')}</MenuItem>
          {COMPLAINT_STATUSES.map((value) => (
            <MenuItem key={value} value={value}>
              {t(`venueReputation.feedback.complaintStatus.${value}`)}
            </MenuItem>
          ))}
        </TextField>
      </Stack>
      <LoadState loading={!list} error={list ? null : error} failedKey="venueSmartCameras.common.loadFailed" onRetry={reread(refetch, 'reputation.feedback')} testId="reputation-feedback-list">
        <Stack spacing={1.5}>
          {list?.items.length === 0 ? <Typography variant="body2">{t('venueReputation.feedback.empty')}</Typography> : null}
          {list?.items.map((item) => (
            <FeedbackCard key={item.id} venueId={venueId} item={item} ai={ai} />
          ))}
        </Stack>
      </LoadState>
      {pages > 1 ? (
        <Stack direction="row" spacing={1} sx={{ alignItems: 'center', justifyContent: 'center' }} component="nav" aria-label={t('venueReputation.feedback.page', { vars: { page, pages } })}>
          <DuncitButton disabled={page <= 1} onClick={() => setPage(page - 1)} data-testid="reputation-feedback-previous">
            {t('venueReputation.feedback.previous')}
          </DuncitButton>
          <Typography variant="body2" data-testid="reputation-feedback-page">
            {t('venueReputation.feedback.page', { vars: { page, pages } })}
          </Typography>
          <DuncitButton disabled={page >= pages} onClick={() => setPage(page + 1)} data-testid="reputation-feedback-next">
            {t('venueReputation.feedback.next')}
          </DuncitButton>
        </Stack>
      ) : null}
    </Stack>
  );
}
