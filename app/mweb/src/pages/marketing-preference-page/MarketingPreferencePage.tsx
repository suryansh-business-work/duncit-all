import { Alert, Card, CardContent, CircularProgress, Divider, Stack, Typography } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import MarketingConsentRow from './MarketingConsentRow';
import { useMarketingConsents } from './useMarketingConsents';
import { RISE_CHILDREN_SX } from '../../components/motion/riseChildren';

/** Offers and news — a yes or no to marketing on each channel, apart from booking updates. RN twin: MarketingPreferenceScreen. */
export default function MarketingPreferencePage() {
  const { t } = useTranslation();
  const { consents, loading, saveFailed, busy, answer } = useMarketingConsents();

  if (loading) {
    return (
      <Stack data-testid="marketing-preference-loading" sx={{ alignItems: 'center', p: 6 }}>
        <CircularProgress aria-label={t('mweb.a11y.loading')} />
      </Stack>
    );
  }
  if (!consents) {
    return <Alert severity="error" data-testid="marketing-preference-error">{t('privacy.marketing.loadFailed')}</Alert>;
  }

  return (
    <Stack data-testid="marketing-preference-page" spacing={2} sx={{ maxWidth: 640, mx: 'auto', pb: 4, ...RISE_CHILDREN_SX }}>
      <Stack spacing={0.5}>
        <Typography component="h1" variant="h6">
          {t('privacy.marketing.title')}
        </Typography>
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>
          {t('privacy.marketing.subtitle')}
        </Typography>
      </Stack>
      {saveFailed && <Alert severity="error">{t('privacy.marketing.saveFailed')}</Alert>}
      <Card>
        <CardContent sx={{ py: 0.5, '&:last-child': { pb: 0.5 } }}>
          <Stack divider={<Divider />}>
            {consents.map((row) => (
              <MarketingConsentRow key={row.channel} row={row} locked={busy !== null} busy={busy === row.channel} onAnswer={answer} />
            ))}
          </Stack>
        </CardContent>
      </Card>
      <Typography variant="body2" sx={{ color: 'text.secondary', px: 1 }}>
        {t('privacy.marketing.always')}
      </Typography>
    </Stack>
  );
}
