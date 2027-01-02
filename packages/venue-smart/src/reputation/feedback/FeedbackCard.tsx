import { Card, CardContent, Chip, Rating, Stack, Typography } from '@mui/material';
import { useDateFormat } from '@duncit/app-settings';
import { useReputationCopy } from '../copy';
import type { OwnerFeedback } from '../reputation.documents';
import { themeLabel } from '../reputation.rules';
import ComplaintPanel from './ComplaintPanel';

interface Props {
  venueId: string;
  item: OwnerFeedback;
  ai: boolean;
}

/** One guest's Duncit feedback: first name only, the stars, the details, their words and notes, whether they may be contacted, and the complaint it opened. */
export default function FeedbackCard({ venueId, item, ai }: Readonly<Props>) {
  const { t, has } = useReputationCopy();
  const { formatDate } = useDateFormat({ timeZoneAware: true });
  return (
    <Card variant="outlined" data-testid="reputation-feedback-item">
      <CardContent>
        <Stack spacing={1}>
          <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center', gap: 1 }}>
            <Rating value={item.overall} readOnly size="small" aria-label={t('venueReputation.common.stars', { vars: { count: item.overall } })} />
            {item.complaint ? <Chip size="small" color="error" variant="outlined" label={t('venueReputation.feedback.complaint')} data-testid="reputation-feedback-flag" /> : null}
          </Stack>
          {item.comment ? (
            <Typography variant="body2" sx={{ fontWeight: 600 }}>
              {item.comment}
            </Typography>
          ) : null}
          <Stack direction="row" sx={{ alignItems: 'center', flexWrap: 'wrap', gap: 1 }}>
            <Typography variant="body2" component="h4" sx={{ color: 'text.secondary' }}>
              {item.customer_name || t('venueReputation.feedback.guest')}
            </Typography>
            {item.created_at ? (
              <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                {formatDate(item.created_at)}
              </Typography>
            ) : null}
          </Stack>
          {item.categories.length > 0 ? (
            <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 1 }}>
              {item.categories.map((row) => (
                <Chip key={row.category} size="small" variant="outlined" label={`${t(`venueReputation.categories.${row.category}`)}: ${t('venueReputation.common.stars', { vars: { count: row.rating } })}`} />
              ))}
            </Stack>
          ) : null}
          {item.tags.length > 0 ? (
            <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 1 }}>
              {item.tags.map((tag) => (
                <Chip key={tag} size="small" label={themeLabel(t, has, tag)} />
              ))}
            </Stack>
          ) : null}
          <Typography variant="caption" sx={{ color: 'text.secondary' }}>
            {t(item.follow_up_consent ? 'venueReputation.feedback.followUpOk' : 'venueReputation.feedback.noFollowUp')}
          </Typography>
          {item.complaint ? <ComplaintPanel venueId={venueId} feedbackId={item.id} complaint={item.complaint} ai={ai} /> : null}
        </Stack>
      </CardContent>
    </Card>
  );
}
