import { useRef } from 'react';
import { Box, Stack, TextField, Tooltip } from '@mui/material';
import AttachFileIcon from '@mui/icons-material/AttachFile';
import GraphicEqIcon from '@mui/icons-material/GraphicEq';
import { DuncitIconButton } from '@duncit/buttons';
import { ChatMicButton, ChatSendButton, type ChatVoice } from '../chat-voice';
import EmojiPicker from './EmojiPicker';
import { useTranslation } from '../i18n/useTranslation';
import ComposerMenu from './ComposerMenu';

interface Props {
  draft: string;
  sending: boolean;
  uploading: boolean;
  /** The textarea, so the mention popup can read and move the caret. */
  inputRef: React.RefObject<HTMLTextAreaElement | null>;
  /** Speech typed into the box (the mic pill), not a voice note. */
  dictation: ChatVoice;
  onDraft: (value: string, caret: number) => void;
  onKeyDown: (event: React.KeyboardEvent) => void;
  onBlur: () => void;
  onSend: () => void;
  onAttach: (file: File) => void;
  onRecord: () => void;
  onShareLocation: () => void;
}

/**
 * The row of controls around the box you type in.
 *
 * Centred, not bottom-aligned: on a one-line box — which is almost always —
 * bottom alignment drops the icons a few pixels below the text and the whole
 * row reads as crooked.
 */
export default function ComposerRow({
  draft,
  sending,
  uploading,
  inputRef,
  dictation,
  onDraft,
  onKeyDown,
  onBlur,
  onSend,
  onAttach,
  onRecord,
  onShareLocation,
}: Readonly<Props>) {
  const { t } = useTranslation();
  const fileRef = useRef<HTMLInputElement | null>(null);
  const hasText = Boolean(draft.trim());
  const listening = dictation.speaking || dictation.reading;

  return (
    <Stack direction="row" spacing={0.5} sx={{
      alignItems: "center"
    }}>
      <Tooltip title={t('shell.chat.composer.attach')}>
        <span>
          <DuncitIconButton
            size="small"
            onClick={() => fileRef.current?.click()}
            disabled={uploading}
            aria-label={t('shell.chat.composer.attach')}
          >
            <AttachFileIcon fontSize="small" />
          </DuncitIconButton>
        </span>
      </Tooltip>
      {/* Any file, not only images — a chat where you cannot send a PDF is a
          chat people leave to send the PDF. */}
      <input
        ref={fileRef}
        type="file"
        hidden
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) onAttach(file);
          event.target.value = '';
        }}
      />

      <EmojiPicker
        disabled={sending}
        onPick={(emoji) => onDraft(draft + emoji, draft.length + emoji.length)}
      />
      <ComposerMenu onShareLocation={onShareLocation} />

      {/* Hidden, not removed, while dictating: what was typed stays, with its caret. */}
      <Box sx={{ flex: 1, minWidth: 0, display: dictation.speaking ? 'none' : 'block' }}>
        <TextField
          fullWidth
          size="small"
          multiline
          // Grows with the message, then scrolls — a composer that can eat the
          // whole panel is a composer that hides the conversation.
          maxRows={6}
          placeholder={t('shell.chat.composer.placeholder')}
          value={draft}
          inputRef={inputRef}
          onChange={(event) =>
            onDraft(event.target.value, event.target.selectionStart ?? event.target.value.length)
          }
          onBlur={onBlur}
          onKeyDown={onKeyDown}
          slotProps={{
            htmlInput: { 'aria-label': t('shell.chat.composer.placeholder') }
          }}
        />
      </Box>

      <Stack direction="row" sx={{ ml: 'auto', alignItems: 'center', gap: 0.5 }}>
        {/* A voice NOTE (an audio message) when there is nothing typed: its own
            waveform icon, so it never reads as the dictation mic beside it. */}
        {!hasText && (
          <Tooltip title={t('shell.chat.composer.recordVoice')}>
            <span>
              <DuncitIconButton
                size="small"
                onClick={onRecord}
                disabled={sending || uploading || listening}
                aria-label={t('shell.chat.composer.recordVoice')}
              >
                <GraphicEqIcon fontSize="small" />
              </DuncitIconButton>
            </span>
          </Tooltip>
        )}
        <ChatMicButton voice={dictation} disabled={dictation.speaking} />
        <ChatSendButton canSend={hasText && !dictation.speaking} sending={sending} onClick={onSend} testId="staff-chat-send" />
      </Stack>
    </Stack>
  );
}
