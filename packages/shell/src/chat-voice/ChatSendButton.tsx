import { CircularProgress, Tooltip } from '@mui/material';
import ArrowUpwardRoundedIcon from '@mui/icons-material/ArrowUpwardRounded';
import { DuncitIconButton } from '@duncit/buttons';
import { useTranslation } from '../i18n/useTranslation';

interface Props {
  /** Pressable: something to send and nothing in the way. */
  canSend: boolean;
  /** A message is on its way: a spinner in the circle, not a blank button. */
  sending?: boolean;
  /** Without it the button submits its form. */
  onClick?: () => void;
  testId?: string;
}

/**
 * The round up-arrow send button every portal chat shares. While a message is
 * on its way it keeps its colour and shows a spinner, so it never turns into
 * an empty grey box.
 */
export default function ChatSendButton({ canSend, sending = false, onClick, testId = 'chat-send' }: Readonly<Props>) {
  const { t } = useTranslation();
  const label = sending ? t('shell.chatVoice.sending') : t('shell.chatVoice.send');
  const live = canSend || sending;
  return (
    <Tooltip title={label}>
      <span>
        <DuncitIconButton
          type={onClick ? 'button' : 'submit'}
          aria-label={label}
          aria-busy={sending || undefined}
          onClick={onClick}
          disabled={!canSend || sending}
          size="small"
          data-testid={testId}
          sx={{
            bgcolor: live ? 'primary.main' : 'action.disabledBackground',
            color: 'primary.contrastText',
            '&:hover': { bgcolor: 'primary.dark' },
            '&.Mui-disabled': { bgcolor: live ? 'primary.main' : 'action.disabledBackground', color: 'primary.contrastText' },
          }}
        >
          {sending ? <CircularProgress size={18} color="inherit" /> : <ArrowUpwardRoundedIcon fontSize="small" />}
        </DuncitIconButton>
      </span>
    </Tooltip>
  );
}
