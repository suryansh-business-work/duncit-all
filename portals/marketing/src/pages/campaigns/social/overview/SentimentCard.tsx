import { Stack, Typography } from '@mui/material';
import { DistributionCard } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import type { SocialSentimentSummary } from '../../../social-accounts-page/queries';
import { useCampaignNumbers } from '../../rates';

/** How the comments on its posts read. Nothing is said of posts nobody's comments have been read of. */
export default function SentimentCard({ sentiment: { positive, neutral, negative, flagged, pending } }: Readonly<{ sentiment: SocialSentimentSummary }>) {
  const { t } = useTranslation();
  const numbers = useCampaignNumbers();
  const buckets = [
    { key: t('marketing.social.sentimentPositive'), count: positive },
    { key: t('marketing.social.sentimentNeutral'), count: neutral },
    { key: t('marketing.social.sentimentNegative'), count: negative },
  ];
  const read = positive + neutral + negative > 0;

  return (
    <Stack spacing={1} data-testid="social-sentiment">
      <DistributionCard title={t('marketing.social.sentimentTitle')} buckets={read ? buckets : []} emptyText={t('marketing.campaigns.social.sentiment.none')} />
      {flagged + pending > 0 && (
        <Typography variant="caption" sx={{ color: 'text.secondary' }}>
          {t('marketing.campaigns.social.sentiment.rest', { vars: { flagged: numbers.count(flagged), pending: numbers.count(pending) } })}
        </Typography>
      )}
    </Stack>
  );
}
