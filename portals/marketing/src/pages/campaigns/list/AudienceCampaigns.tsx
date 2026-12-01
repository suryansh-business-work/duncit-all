import { useMemo } from 'react';
import { Stack, Typography } from '@mui/material';
import { CAMPAIGN_CHANNELS } from '@duncit/utils';
import { useTranslation } from '@duncit/app-settings';
import { useUserData } from '@duncit/user-context';
import { isSocialChannel, mayUseChannel } from '../channels';
import CampaignTable from './CampaignTable';

/** On a saved audience's page: every campaign that was sent to it, of the channels this person works with. Nobody posts to a list. */
export default function AudienceCampaigns({ listId }: Readonly<{ listId: string }>) {
  const { t } = useTranslation();
  const { user } = useUserData();
  const roles = user?.roles;
  const channels = useMemo(() => CAMPAIGN_CHANNELS.filter((channel) => !isSocialChannel(channel) && mayUseChannel(roles, channel)), [roles]);

  if (channels.length === 0) return null;
  return (
    <Stack component="section" spacing={1} aria-labelledby="audience-campaigns-title" data-testid="audience-campaigns">
      <Typography id="audience-campaigns-title" variant="h6" component="h2">
        {t('shell.nav.campaigns')}
      </Typography>
      <CampaignTable
        title={t('shell.nav.campaigns')}
        tableId="marketing-audience-campaigns"
        channels={channels}
        listId={listId}
        emptyText={t('marketing.campaigns.audienceNone')}
      />
    </Stack>
  );
}
