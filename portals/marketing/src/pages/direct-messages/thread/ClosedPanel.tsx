import { Alert, AlertTitle, Stack, Typography } from '@mui/material';
import LockClockIcon from '@mui/icons-material/LockClock';
import { useDateFormat, useTranslation } from '@duncit/app-settings';
import type { SocialConversation } from '../../inbox-page/dm.queries';

/** In place of the message box once replies have closed: why, since when, and what can still be done. */
export default function ClosedPanel({ conversation }: Readonly<{ conversation: SocialConversation }>) {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat();
  const since = conversation.last_inbound_at
    ? t('marketing.chats.closedSince', { vars: { time: formatDateTime(conversation.last_inbound_at) } })
    : t('marketing.chats.closedNeverWrote');
  return (
    <Alert severity="info" icon={<LockClockIcon />} data-testid="chat-closed">
      <AlertTitle>{t('marketing.chats.closedTitle')}</AlertTitle>
      <Stack spacing={0.5}>
        <Typography variant="body2">{since}</Typography>
        <Typography variant="body2">{t('marketing.chats.closedWhy')}</Typography>
        <Typography variant="body2">{t('marketing.chats.closedNext')}</Typography>
      </Stack>
    </Alert>
  );
}
