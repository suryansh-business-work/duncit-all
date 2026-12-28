import { useQuery } from '@apollo/client/react';
import { Alert, Stack } from '@mui/material';
import { parseApiError } from '@duncit/utils';
import { useTranslation } from '@duncit/app-settings';
import { KpiGrid } from '../../analytics-shared/AnalyticsLayout';
import { useCampaignNumbers } from '../rates';
import type { ContentPanelProps } from '../registry';
import { useMoney } from './cost/useMoney';
import { isReadable } from './cost/WalletAlerts';
import FailuresCard from './FailuresCard';
import LeftOutCard from './LeftOutCard';
import { costTiles, UNFINISHED } from './overview/overview-tiles';
import { WHATSAPP_CAMPAIGN, WHATSAPP_WALLET, type WhatsappCampaignSource, type WhatsappWallet } from './queries';

/** A campaign going out is read again this often: what the wallet held is written down as it starts. */
const POLL_MS = 10_000;

function Overview({ campaignId, detail }: Readonly<ContentPanelProps>) {
  const { t } = useTranslation();
  const numbers = useCampaignNumbers();
  const { stats, state } = detail.campaign;
  const money = useMoney(stats.currency);
  const { data, error } = useQuery<{ campaignDetail: WhatsappCampaignSource }>(WHATSAPP_CAMPAIGN, {
    variables: { id: campaignId },
    fetchPolicy: 'no-cache',
    pollInterval: state === 'SENDING' ? POLL_MS : 0,
  });
  const asked = useQuery<{ whatsappWallet: WhatsappWallet }>(WHATSAPP_WALLET, {
    variables: { fresh: false },
    fetchPolicy: 'no-cache',
    skip: !UNFINISHED.has(state),
  });
  const whatsapp = data?.campaignDetail.whatsapp;
  const now = asked.data?.whatsappWallet;

  return (
    <Stack spacing={2}>
      {error && !data && <Alert severity="error">{parseApiError(error, t('marketing.campaigns.loadFailed'))}</Alert>}
      {whatsapp && <KpiGrid tiles={costTiles({ t, numbers, money, state, stats, whatsapp, wallet: now && isReadable(now) ? now : null })} />}
      {whatsapp && <FailuresCard failures={whatsapp.failures} />}
      <LeftOutCard skips={detail.skips} />
    </Stack>
  );
}

/** What a WhatsApp campaign has cost, what it is still held to, why messages failed, and who was left out of it and why. A draft has none of it. */
export default function WhatsappOverview(props: Readonly<ContentPanelProps>) {
  return props.detail.campaign.state === 'DRAFT' ? null : <Overview {...props} />;
}
