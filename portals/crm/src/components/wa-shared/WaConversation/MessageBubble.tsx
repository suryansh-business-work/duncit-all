import { Box, Chip, Paper, Stack, Typography } from '@mui/material';
import DoneIcon from '@mui/icons-material/Done';
import DoneAllIcon from '@mui/icons-material/DoneAll';
import ErrorOutlineIcon from '@mui/icons-material/ErrorOutlineOutlined';
import ScheduleIcon from '@mui/icons-material/Schedule';
import type { SvgIconComponent } from '@mui/icons-material';
import { formatDateTime } from '@duncit/app-settings';
import { useTranslation } from '@duncit/shell';
import { waAccountLabel, waMessageStatusView } from '@duncit/utils';
import type { WaAccount } from '../waAccounts.gql';
import type { WaChatMessage } from '../waOps.gql';
import MessageMedia from './MessageMedia';

/** The tick of a sent message; the word beside it says the same. */
const STATUS_ICONS: Readonly<Record<string, SvgIconComponent>> = {
  SENDING: ScheduleIcon,
  SENT: DoneIcon,
  DELIVERED: DoneAllIcon,
  READ: DoneAllIcon,
  FAILED: ErrorOutlineIcon,
};

function Status({ status }: Readonly<{ status: string }>) {
  const { t } = useTranslation();
  const view = waMessageStatusView(status);
  const Icon = STATUS_ICONS[status] ?? DoneIcon;
  return (
    <Stack component="span" direction="row" spacing={0.5} sx={{ alignItems: 'center' }}>
      <Icon fontSize="inherit" color={view.tone === 'default' ? 'action' : view.tone} />
      <span>{t(view.labelKey)}</span>
    </Stack>
  );
}

interface Props {
  message: WaChatMessage;
  name: string;
  accounts: readonly WaAccount[];
}

/** Which of several accounts a message is on, in words; nothing to tell while there is one. */
function accountOf(message: WaChatMessage, accounts: readonly WaAccount[]): string | null {
  if (!message.account_phone || accounts.filter((account) => account.is_linked).length < 2) return null;
  const account = accounts.find((item) => item.phone === message.account_phone);
  return waAccountLabel(account ?? { phone: message.account_phone }, '');
}

/** One message: its text and file, when, and how far a sent one got. */
export default function MessageBubble({ message, name, accounts }: Readonly<Props>) {
  const { t } = useTranslation();
  const account = accountOf(message, accounts);
  const sent = message.direction === 'OUT';
  return (
    <Box component="article" aria-label={sent ? t('crmWaGen.chat.fromUs') : t('crmWaGen.chat.fromThem', { vars: { name } })} sx={{ alignSelf: sent ? 'flex-end' : 'flex-start', maxWidth: { xs: '92%', sm: '75%' } }}>
      <Paper variant="outlined" sx={{ px: 1.5, py: 1, borderRadius: 2, bgcolor: sent ? 'action.selected' : 'background.paper' }}>
        <Stack spacing={0.75}>
          {message.group_name ? (
            <Typography variant="caption" sx={{ fontWeight: 700 }}>
              {message.group_name}
            </Typography>
          ) : null}
          <MessageMedia message={message} name={name} />
          {message.text ? (
            <Typography variant="body2" sx={{ whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>
              {message.text}
            </Typography>
          ) : null}
          <Stack direction="row" spacing={1} useFlexGap sx={{ alignItems: 'center', flexWrap: 'wrap', typography: 'caption', color: 'text.secondary' }}>
            <span>{formatDateTime(message.sent_at)}</span>
            {sent ? <Status status={message.status} /> : null}
            {sent && message.sent_by_name ? <span>{t('crmWaGen.chat.sentBy', { vars: { name: message.sent_by_name } })}</span> : null}
            {account ? <span>{t('crmWaGen.accounts.via', { vars: { account } })}</span> : null}
            {message.broadcast_id ? <Chip size="small" variant="outlined" label={t('crmWaGen.chat.bulk')} /> : null}
          </Stack>
          {message.error ? (
            <Typography variant="caption" color="error">
              {message.error}
            </Typography>
          ) : null}
        </Stack>
      </Paper>
    </Box>
  );
}
