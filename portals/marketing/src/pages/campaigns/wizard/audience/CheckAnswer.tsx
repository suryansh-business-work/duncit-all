import { Checkbox, FormControlLabel, LinearProgress, Stack, Typography } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import { isAppChannel, type CampaignChannel } from '../../channels';
import type { CampaignAudienceCheck } from '../../queries';
import { rateOf, useCampaignNumbers } from '../../rates';
import FoundReach from '../../../found-contacts/FoundReach';
import SkipReasons from '../../shared/SkipReasons';
import AppReach from './AppReach';
import { checkSentence } from './check-copy';
import ConsentReach from './ConsentReach';
import WhatsappReach from './WhatsappReach';

interface Props {
  channel: CampaignChannel;
  check: CampaignAudienceCheck;
  agreed: boolean;
  onAgree: (agreed: boolean) => void;
}

/** What the check answered: the sentence, the share it reaches, why the rest is left out, and the reader's word for it. */
export default function CheckAnswer({ channel, check, agreed, onAgree }: Readonly<Props>) {
  const { t } = useTranslation();
  const numbers = useCampaignNumbers();
  const { total, reachable } = check;
  const leavesOut = reachable > 0 && reachable < total;

  return (
    <Stack spacing={1.5}>
      <Typography variant="h6" component="p" data-testid="check-sentence">
        {total === 0 ? t('marketing.campaigns.check.emptyAudience') : checkSentence(t, channel, check, numbers.count)}
      </Typography>
      <LinearProgress
        variant="determinate"
        color={reachable > 0 ? 'success' : 'error'}
        value={Math.round((rateOf(reachable, total) ?? 0) * 100)}
        aria-label={t('marketing.campaigns.check.share')}
        sx={{ height: 8, borderRadius: 1 }}
      />
      {isAppChannel(channel) && <AppReach check={check} />}
      {channel === 'WHATSAPP' && <WhatsappReach check={check} />}
      <ConsentReach check={check} />
      <FoundReach found={check.found} />
      <SkipReasons skips={check.skips} />
      {leavesOut && (
        <FormControlLabel
          control={<Checkbox checked={agreed} onChange={(event) => onAgree(event.target.checked)} />}
          label={t('marketing.campaigns.check.agree', { vars: { n: numbers.count(reachable) } })}
        />
      )}
    </Stack>
  );
}
