import { Box, CircularProgress, Stack, Switch, Typography } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { fireAndForget, logs } from '@duncit/logs';
import { useDateFormat, useTranslation } from '@duncit/app-settings';
import { marketingConsentNote, marketingConsentSentence, needsMarketingAnswer, type MarketingChannel } from '@duncit/utils';
import type { MarketingConsent } from './queries';

interface Props {
  row: MarketingConsent;
  /** Another channel is being saved, or this one is. */
  locked: boolean;
  busy: boolean;
  onAnswer: (channel: MarketingChannel, agreed: boolean) => Promise<void>;
}

/** One channel: the exact sentence a yes agrees to, its switch, and what we hold on record. */
export default function MarketingConsentRow({ row, locked, busy, onAnswer }: Readonly<Props>) {
  const { t } = useTranslation();
  const { formatDate } = useDateFormat();
  const sentence = marketingConsentSentence(t, row.channel);
  const note = marketingConsentNote(t, row, formatDate);
  const answer = (agreed: boolean) => fireAndForget(onAnswer(row.channel, agreed), logs.mWeb, 'marketing-preference', 'answer');

  return (
    <Stack data-testid={`marketing-consent-${row.channel}`} spacing={0.5} sx={{ py: 1.5 }}>
      <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center' }}>
        <Typography sx={{ flex: 1, minWidth: 0 }}>{sentence}</Typography>
        {busy ? (
          <CircularProgress size={20} sx={{ m: 1 }} aria-label={t('mweb.a11y.loading')} />
        ) : (
          <Switch
            checked={row.enabled}
            disabled={locked || !row.reachable}
            onChange={(event) => answer(event.target.checked)}
            slotProps={{ input: { 'aria-label': sentence } }}
          />
        )}
      </Stack>
      {note && (
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>
          {note}
        </Typography>
      )}
      {needsMarketingAnswer(row) && (
        <Box>
          <DuncitButton size="small" disabled={locked} onClick={() => answer(true)}>
            {t('privacy.marketing.agree')}
          </DuncitButton>
        </Box>
      )}
    </Stack>
  );
}
