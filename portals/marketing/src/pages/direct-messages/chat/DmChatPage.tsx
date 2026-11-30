import { Navigate, useParams } from 'react-router';
import { Alert, LinearProgress, Stack } from '@mui/material';
import { PageHeader } from '@duncit/ui';
import { parseApiError } from '@duncit/utils';
import { useTranslation } from '@duncit/app-settings';
import { DM_PATH } from '../../../lib/routes';
import { PLATFORM_LABEL } from '../../social-accounts-page/copy';
import { networkOf } from '../copy';
import ChannelCard from '../overview/ChannelCard';
import { useChannels } from '../useChannels';
import ChatWorkspace from './ChatWorkspace';

/**
 * Marketing → Direct Messages → one network: its chats, only while a connected
 * account may use them. Until then the page says what is missing and where to
 * connect it, never a chat that cannot be answered.
 */
export default function DmChatPage() {
  const { t } = useTranslation();
  const platform = networkOf(useParams().network);
  const { channels, loading, error } = useChannels();
  if (!platform) return <Navigate to={DM_PATH} replace />;
  const channel = channels.find((one) => one.platform === platform);
  if (channel?.enabled) return <ChatWorkspace key={platform} channel={channel} />;
  return (
    <Stack spacing={2} sx={{ p: 2 }} data-testid="dm-chat-off">
      <PageHeader title={t('marketing.chats.networkTitle', { vars: { network: t(PLATFORM_LABEL[platform]) } })} subtitle={t('marketing.chats.networkOff')} />
      {loading && <LinearProgress aria-label={t('marketing.chats.loading')} />}
      {error && <Alert severity="error">{parseApiError(error)}</Alert>}
      {channel && <ChannelCard channel={channel} />}
    </Stack>
  );
}
