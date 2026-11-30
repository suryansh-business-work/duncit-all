import { useId } from 'react';
import { useMutation } from '@apollo/client/react';
import { Stack, Typography } from '@mui/material';
import SyncIcon from '@mui/icons-material/Sync';
import { DuncitButton } from '@duncit/buttons';
import { notifyError, notifySuccess } from '@duncit/dialogs';
import { SectionCard } from '@duncit/ui';
import { useDateFormat, useTranslation } from '@duncit/app-settings';
import { parseApiError } from '@duncit/utils';
import { KpiGrid } from '../../../analytics-shared/AnalyticsLayout';
import { channelLabel } from '../../labels';
import { CAMPAIGN_DETAIL } from '../../queries';
import { useCampaignNumbers } from '../../rates';
import { REFRESH_SOCIAL_CAMPAIGN_INSIGHTS, type SocialCampaignInsights } from '../queries';
import { figureTiles, freeAt, gapsOf, limitedWhy } from './figures';
import GapList from './GapList';
import { useFigureFormat } from './useFigureFormat';
import { useIsAhead } from './useIsAhead';

interface Props {
  insights: SocialCampaignInsights;
}

/** When the network was last asked, and when it is asked next. */
function useReadText({ read_at, next_read_at }: SocialCampaignInsights): string {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat({ timeZoneAware: true });
  const soon = !useIsAhead(next_read_at ? Date.parse(next_read_at) : 0);
  const last = read_at ? t('marketing.campaigns.social.read.last', { vars: { time: formatDateTime(read_at) } }) : t('marketing.campaigns.social.read.never');
  if (!next_read_at) return `${last} ${t('marketing.campaigns.social.read.over')}`;
  return `${last} ${soon ? t('marketing.campaigns.social.read.soon') : t('marketing.campaigns.social.read.next', { vars: { time: formatDateTime(next_read_at) } })}`;
}

/** Why it cannot be asked now; nothing when it can. */
function useHeldBack(insights: SocialCampaignInsights): string {
  const { t } = useTranslation();
  const held = useIsAhead(freeAt(insights));
  if (insights.reading) return t('marketing.campaigns.social.read.reading');
  if (!held) return '';
  return limitedWhy(insights) || t('marketing.campaigns.social.read.fresh');
}

/** What the network itself says of the posts: the figures it gives, why the others are not there, and asking it again. */
export default function ReadCard({ insights }: Readonly<Props>) {
  const { t } = useTranslation();
  const numbers = useCampaignNumbers();
  const format = useFigureFormat();
  const whyId = useId();
  const read = useReadText(insights);
  const heldBack = useHeldBack(insights);
  const { channel, id } = insights;
  const [refresh, { loading }] = useMutation(REFRESH_SOCIAL_CAMPAIGN_INSIGHTS, {
    variables: { id },
    // The figures at the top of the page, and the links and times under them.
    refetchQueries: [{ query: CAMPAIGN_DETAIL, variables: { channel, id } }],
  });

  const readNow = async () => {
    try {
      await refresh();
      notifySuccess(t('marketing.campaigns.social.read.done'));
    } catch (failure) {
      notifyError(parseApiError(failure, t('marketing.campaigns.social.read.failed')));
    }
  };

  return (
    <SectionCard
      title={t('marketing.campaigns.social.read.title', { vars: { network: channelLabel(t, channel) } })}
      subtitle={read}
      action={
        <DuncitButton size="small" startIcon={<SyncIcon />} loading={loading} disabled={heldBack !== ''} aria-describedby={heldBack ? whyId : undefined} onClick={readNow}>
          {t('marketing.campaigns.social.read.refresh')}
        </DuncitButton>
      }
    >
      <Stack spacing={2}>
        <Typography id={whyId} variant="body2" role="status" sx={{ color: 'text.secondary' }} data-testid="social-read-held">
          {heldBack}
        </Typography>
        <KpiGrid tiles={figureTiles({ t, numbers, format, insights })} />
        <GapList gaps={gapsOf(insights.figures)} />
      </Stack>
    </SectionCard>
  );
}
