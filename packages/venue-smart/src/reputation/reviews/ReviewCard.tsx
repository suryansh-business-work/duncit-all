import { useState } from 'react';
import { Alert, Box, Card, CardContent, Chip, Rating, Stack, Typography } from '@mui/material';
import AutoAwesomeIcon from '@mui/icons-material/AutoAwesomeOutlined';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutlineOutlined';
import EditIcon from '@mui/icons-material/EditOutlined';
import type { VenueReplyStyle } from '@duncit/gql-types';
import { useDateFormat } from '@duncit/app-settings';
import { DuncitButton } from '@duncit/buttons';
import { onPhone, softButtonSx } from '../../common/phone';
import { useReputationCopy } from '../copy';
import type { GoogleReview } from '../reputation.documents';
import ReplyDialog from './ReplyDialog';
import { useReviewActions } from './useReviewActions';

/** At phone width Write and Remove are words alone, as in the app. */
const NO_ICON_SX = onPhone({ '& .MuiButton-startIcon': { display: 'none' } });
/** Remove reply at phone width: the app's neutral outline rather than red words. */
const REMOVE_SX = onPhone({ color: 'text.primary', border: 1, borderColor: 'divider' });

interface Props {
  venueId: string;
  review: GoogleReview;
  ai: boolean;
  style: VenueReplyStyle;
}

/** One Google review: who, the stars, what they wrote and the venue's reply, with Draft with AI, Write or Edit reply, and Remove reply. */
export default function ReviewCard({ venueId, review, ai, style }: Readonly<Props>) {
  const { t } = useReputationCopy();
  const { formatDate } = useDateFormat({ timeZoneAware: true });
  const [writing, setWriting] = useState(false);
  const actions = useReviewActions(venueId, review.name);
  const stars = t('venueReputation.common.stars', { vars: { count: review.rating } });
  return (
    <Card variant="outlined" data-testid="reputation-review">
      <CardContent>
        <Stack spacing={1}>
          <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 1 }}>
            <Typography variant="subtitle1" component="h4">
              {review.reviewer || t('venueReputation.reviews.anonymous')}
            </Typography>
            <Rating value={review.rating} readOnly size="small" aria-label={stars} />
          </Stack>
          <Typography variant="caption" sx={{ color: 'text.secondary' }}>
            {formatDate(review.created_at)}
          </Typography>
          <Typography variant="body2" sx={{ fontStyle: review.comment ? 'normal' : 'italic', fontWeight: 600 }}>
            {review.comment || t('venueReputation.reviews.noComment')}
          </Typography>
          {review.reply ? (
            <Box sx={{ p: 1.5, borderRadius: 2, bgcolor: 'action.hover' }} data-testid="reputation-review-reply">
              <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                {t('venueReputation.reviews.yourReply')}
              </Typography>
              <Typography variant="body2">{review.reply}</Typography>
            </Box>
          ) : null}
          {review.reply_pending ? <Chip size="small" color="info" label={t('venueReputation.reviews.pending')} sx={{ alignSelf: 'flex-start' }} /> : null}
          <Stack direction="row" sx={[{ flexWrap: 'wrap', gap: 1 }, onPhone({ flexDirection: 'column' })]}>
            {ai ? (
              <DuncitButton size="small" variant="outlined" startIcon={<AutoAwesomeIcon />} disabled={actions.busy} onClick={() => actions.draft(style)} sx={softButtonSx} data-testid="reputation-review-draft">
                {t('venueReputation.reviews.draftAi')}
              </DuncitButton>
            ) : null}
            <DuncitButton size="small" variant="outlined" startIcon={<EditIcon />} disabled={actions.busy} onClick={() => setWriting(true)} sx={[softButtonSx, NO_ICON_SX]} data-testid="reputation-review-write">
              {t(review.reply ? 'venueReputation.reviews.edit' : 'venueReputation.reviews.write')}
            </DuncitButton>
            {review.reply ? (
              <DuncitButton size="small" color="error" startIcon={<DeleteOutlineIcon />} disabled={actions.busy} onClick={actions.remove} sx={[REMOVE_SX, NO_ICON_SX]} data-testid="reputation-review-remove">
                {t('venueReputation.reviews.deleteReply')}
              </DuncitButton>
            ) : null}
          </Stack>
          {actions.error && !writing ? (
            <Alert severity="error" role="alert" data-testid="reputation-review-error">
              {actions.error}
            </Alert>
          ) : null}
        </Stack>
      </CardContent>
      {writing ? <ReplyDialog title={t(review.reply ? 'venueReputation.reviews.edit' : 'venueReputation.reviews.write')} text={review.reply} save={actions.save} error={actions.error} onClose={() => setWriting(false)} /> : null}
    </Card>
  );
}
