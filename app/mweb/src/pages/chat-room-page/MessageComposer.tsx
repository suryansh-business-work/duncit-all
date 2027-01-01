import type { Ref } from 'react';
import { Stack, TextField, Tooltip } from '@mui/material';
import SendRoundedIcon from '@mui/icons-material/SendRounded';
import ImageOutlinedIcon from '@mui/icons-material/ImageOutlined';
import EmojiEmotionsIcon from '@mui/icons-material/EmojiEmotions';
import { DuncitIconButton, DuncitRoundButton } from '@duncit/buttons';
import { useTranslation } from '../../i18n/useTranslation';
import { SEND_BUTTON_SX } from '../support-chat/calmStyles';
import { SEND_BOUNCE_SX } from './chatMotion';

interface MessageComposerProps {
  text: string;
  setText: (v: string | ((p: string) => string)) => void;
  onSend: () => void;
  onOpenPicker: () => void;
  onOpenEmoji: (el: HTMLElement) => void;
  /** The text area, so the @ list can read and place the caret. */
  inputRef?: Ref<HTMLTextAreaElement>;
  /** The caret moved (typing, clicking, arrow keys) — the @ list follows it. */
  onCaretMove?: () => void;
  /** Enter while the @ list is open picks its first name instead of sending. */
  onEnterPick?: () => boolean;
}

export default function MessageComposer({
  text,
  setText,
  onSend,
  onOpenPicker,
  onOpenEmoji,
  inputRef,
  onCaretMove,
  onEnterPick,
}: Readonly<MessageComposerProps>) {
  const { t } = useTranslation();
  return (
    <Stack
      direction="row"
      spacing={1}
      sx={{
        alignItems: "flex-end",
        px: { xs: 1.25, sm: 2 },
        py: 1,
        bgcolor: 'background.paper',
        borderTop: 1,
        borderColor: 'divider',
      }}>
      {/* One pill: emoji, the words, then the picture. */}
      <Stack
        direction="row"
        sx={{ flex: 1, minWidth: 0, alignItems: 'flex-end', px: 0.5, borderRadius: '24px', bgcolor: 'action.hover' }}
      >
        <DuncitIconButton
          aria-label={t('mweb.chat.emoji')}
          data-testid="chat-emoji-toggle"
          onClick={(e) => onOpenEmoji(e.currentTarget)}
          sx={{ width: 44, height: 44 }}
        >
          <EmojiEmotionsIcon />
        </DuncitIconButton>
        <TextField
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={t('mweb.common.typeAMessage')}
          fullWidth
          size="small"
          multiline
          maxRows={4}
          data-testid="chat-input-field"
          inputRef={inputRef}
          onSelect={onCaretMove}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              if (!onEnterPick?.()) onSend();
            }
          }}
          slotProps={{
            input: { sx: { minHeight: 44, px: 0.5, '& fieldset': { border: 0 } } },
            htmlInput: { 'aria-label': t('mweb.common.typeAMessage'), 'data-testid': 'chat-input' },
          }}
        />
        <Tooltip title={t('mweb.chatRoom.image')}>
          <DuncitIconButton onClick={onOpenPicker} data-testid="chat-pick-image" sx={{ width: 44, height: 44 }}>
            <ImageOutlinedIcon />
          </DuncitIconButton>
        </Tooltip>
      </Stack>
      <DuncitRoundButton
        size="large"
        aria-label={t('mweb.common.sendMessage')}
        onClick={onSend}
        disabled={!text.trim()}
        sx={{ ...SEND_BUTTON_SX, ...SEND_BOUNCE_SX }}
        data-testid="chat-send"
      >
        <SendRoundedIcon />
      </DuncitRoundButton>
    </Stack>
  );
}
