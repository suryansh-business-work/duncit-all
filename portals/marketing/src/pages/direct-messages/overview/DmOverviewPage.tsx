import { Alert, Grid, LinearProgress, Stack } from '@mui/material';
import { useNavigate } from 'react-router';
import { PageHeader } from '@duncit/ui';
import { parseApiError } from '@duncit/utils';
import { useTranslation } from '@duncit/app-settings';
import { dmPath } from '../../../lib/routes';
import ChatTools from '../ChatTools';
import { useChannels } from '../useChannels';
import type { SocialChatSummary } from '../queries';
import ChannelCard from './ChannelCard';

/**
 * Marketing → Direct Messages: every network, whether its messages can be
 * answered here and by which accounts, with the AI review and the export over
 * all of them.
 */
export default function DmOverviewPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { channels, loading, error } = useChannels();
  // A review of every network does not say which one a chat is on: the first network that can be opened finds it by its id.
  const first = channels.find((channel) => channel.enabled)?.platform;
  const openChat = (id: string, summary: SocialChatSummary) => {
    const platform = summary.platform ?? first;
    if (platform) navigate(dmPath(platform, id));
  };
  return (
    <Stack spacing={2} sx={{ p: 2 }} data-testid="dm-overview-page">
      <PageHeader title={t('marketing.chats.title')} subtitle={t('marketing.chats.subtitle')} actions={<ChatTools scope={{}} onOpenChat={openChat} />} />
      {loading && <LinearProgress aria-label={t('marketing.chats.loading')} />}
      {error && <Alert severity="error">{parseApiError(error)}</Alert>}
      <Grid container spacing={2}>
        {channels.map((channel) => (
          <Grid key={channel.platform} size={{ xs: 12, sm: 6, lg: 4 }}>
            <ChannelCard channel={channel} />
          </Grid>
        ))}
      </Grid>
    </Stack>
  );
}
