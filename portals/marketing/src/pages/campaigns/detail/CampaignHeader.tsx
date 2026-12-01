import { Link as RouterLink } from 'react-router';
import { Box, Link, Stack } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { EM_DASH } from '@duncit/table';
import { BackHeader, InfoRow } from '@duncit/ui';
import { useDateFormat, useTranslation } from '@duncit/app-settings';
import { AUDIENCE_PATHS } from '../../audiences-page/paths';
import { CHANNEL_PATH, channelColor } from '../channels';
import { actionLabel, channelLabel } from '../labels';
import { audienceText } from '../list/campaign-columns';
import type { CampaignAction, CampaignRow } from '../queries';
import { ChannelIcon, StateChip } from '../shared/history';
import { ACTION_ICONS, offeredActions } from '../shared/useCampaignActions';
import DeletedChip from '../social/deleted/DeletedChip';

interface Props {
  campaign: CampaignRow;
  busy: boolean;
  onAction: (action: CampaignAction) => void;
  onBack: () => void;
}

const FACTS = { display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr 1fr', md: 'repeat(3, 1fr)', xl: 'repeat(6, 1fr)' } } as const;

/** Who it goes to, linked to the saved list it came from. */
function Audience({ campaign }: Readonly<{ campaign: CampaignRow }>) {
  const { t } = useTranslation();
  const { main, under } = audienceText(t, campaign.audience);
  const text = under ? `${main} · ${under}` : main;
  const { list_id } = campaign.audience;
  if (!list_id) return <>{text}</>;
  return (
    <Link component={RouterLink} to={AUDIENCE_PATHS.list(list_id)}>
      {text}
    </Link>
  );
}

/** A campaign's name, where it stands, who it is for and when, and everything that can be done with it. */
export default function CampaignHeader({ campaign, busy, onAction, onBack }: Readonly<Props>) {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat({ timeZoneAware: true });
  const when = (time: string | null) => (time ? formatDateTime(time) : EM_DASH);
  const channel = channelLabel(t, campaign.channel);

  return (
    <Stack spacing={2}>
      <BackHeader
        onBack={onBack}
        backAriaLabel={t('marketing.campaigns.backToList')}
        eyebrow={
          <Stack direction="row" spacing={1} sx={{ alignItems: 'center', typography: 'overline' }}>
            <ChannelIcon channel={campaign.channel} color={channelColor(campaign.channel)} fontSize="small" />
            <Link component={RouterLink} to={CHANNEL_PATH[campaign.channel]} color="inherit" underline="hover">
              {channel}
            </Link>
          </Stack>
        }
        title={campaign.name}
        actions={
          <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap' }}>
            <DeletedChip campaign={campaign} />
            <StateChip state={campaign.state} />
          </Stack>
        }
      />
      <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap' }} role="group" aria-label={t('marketing.campaigns.actionsFor', { vars: { name: campaign.name } })}>
        {offeredActions(campaign).map((action) => (
          <DuncitButton
            key={action}
            size="small"
            variant="outlined"
            color={action === 'DELETE' || action === 'CANCEL' ? 'error' : 'primary'}
            startIcon={ACTION_ICONS[action]}
            disabled={busy}
            onClick={() => onAction(action)}
          >
            {actionLabel(t, action, campaign.channel)}
          </DuncitButton>
        ))}
      </Stack>
      {campaign.description && <Box sx={{ typography: 'body2', color: 'text.secondary' }}>{campaign.description}</Box>}
      <Box sx={FACTS} data-testid="campaign-facts">
        <InfoRow label={t('marketing.common.audience')} value={<Audience campaign={campaign} />} />
        <InfoRow label={t('marketing.campaigns.column.scheduled')} value={when(campaign.scheduled_at)} />
        <InfoRow label={t('marketing.campaigns.detail.started')} value={when(campaign.started_at)} />
        <InfoRow label={t('marketing.campaigns.column.finished')} value={when(campaign.sent_at)} />
        {campaign.ends_at && <InfoRow label={t('marketing.campaigns.detail.ends')} value={when(campaign.ends_at)} />}
        <InfoRow label={t('marketing.campaigns.column.createdBy')} value={campaign.created_by || EM_DASH} />
        <InfoRow label={t('shell.common.created')} value={when(campaign.created_at)} />
      </Box>
    </Stack>
  );
}
