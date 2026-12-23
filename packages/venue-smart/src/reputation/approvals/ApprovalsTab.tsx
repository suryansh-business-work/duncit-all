import { useState } from 'react';
import { useQuery } from '@apollo/client/react';
import { MenuItem, Stack, TextField, Typography } from '@mui/material';
import type { VenueReplyStatus } from '@duncit/gql-types';
import { useReread } from '../../common/host';
import LoadState from '../../common/LoadState';
import { useReputationCopy } from '../copy';
import { REVIEW_REPLIES } from '../reputation.documents';
import { REPLY_STATUSES } from '../reputation.rules';
import type { SectionProps } from '../section.types';
import ReplyRow from './ReplyRow';

/** The venue's replies to Google reviews: waiting for approval (first), posted or discarded. Approving one posts it on Google. */
export default function ApprovalsTab({ venueId }: Readonly<SectionProps>) {
  const { t } = useReputationCopy();
  const reread = useReread();
  const [status, setStatus] = useState<VenueReplyStatus>('PENDING_APPROVAL');
  const { data, error, refetch } = useQuery(REVIEW_REPLIES, { variables: { venue_id: venueId, status } });
  const replies = data?.venueReviewReplies;
  return (
    <Stack spacing={2} data-testid="reputation-approvals">
      <TextField select size="small" label={t('venueReputation.approvals.show')} value={status} onChange={(event) => setStatus(event.target.value as VenueReplyStatus)} sx={{ maxWidth: 260 }}>
        {REPLY_STATUSES.map((value) => (
          <MenuItem key={value} value={value}>
            {t(`venueReputation.approvals.status.${value}`)}
          </MenuItem>
        ))}
      </TextField>
      <LoadState loading={!replies} error={replies ? null : error} failedKey="venueSmartCameras.common.loadFailed" onRetry={reread(refetch, 'reputation.replies')} testId="reputation-replies">
        <Stack spacing={1.5}>
          {replies?.length === 0 ? <Typography variant="body2">{t('venueReputation.approvals.empty')}</Typography> : null}
          {replies?.map((reply) => (
            <ReplyRow key={reply.id} venueId={venueId} reply={reply} />
          ))}
        </Stack>
      </LoadState>
    </Stack>
  );
}
