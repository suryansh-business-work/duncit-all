import { useRef, useState, type KeyboardEvent } from 'react';
import { Chip, CircularProgress, FormHelperText, InputBase, Stack } from '@mui/material';
import AttachFileIcon from '@mui/icons-material/AttachFile';
import MicNoneOutlinedIcon from '@mui/icons-material/MicNoneOutlined';
import StopRoundedIcon from '@mui/icons-material/StopRounded';
import SendRoundedIcon from '@mui/icons-material/SendRounded';
import { DuncitIconButton } from '@duncit/buttons';
import { aiSwitchedOffNotice, appendHeard, raiseAiLimit, toggleAskDuncitMic, type AskDuncitAttachmentView } from '@duncit/utils';
import { useImagekitUpload } from '../../utils/imagekit';
import { useAttachmentGate } from '../../utils/uploadLimits';
import { useTranslation } from '../../i18n/useTranslation';
import { SEND_BUTTON_SX } from '../support-chat/calmStyles';
import type { VoiceError } from './useVoice';

interface Props {
  streaming: boolean;
  sending: boolean;
  maxChars: number;
  maxAttachments: number;
  voiceEnabled: boolean;
  /** AI is switched off for the person: the mic looks off, and pressing it says why. */
  voiceOff?: boolean;
  recording: boolean;
  transcribing: boolean;
  onSend: (text: string, attachments: AskDuncitAttachmentView[]) => void;
  onStop: () => void;
  onRecordStart: () => Promise<VoiceError | null>;
  onRecordStop: () => Promise<string | null>;
}

const ACCEPT = 'image/*,application/pdf,text/plain,text/csv';

const kindOf = (mime: string) => {
  if (mime.startsWith('image/')) return 'IMAGE';
  return mime === 'application/pdf' ? 'PDF' : 'FILE';
};

/** Every control in the bar is the same 44px square (the touch minimum), lined up with the last text line. */
const CONTROL_SX = { flexShrink: 0, width: 44, height: 44 } as const;
/**
 * An empty box is exactly one line: the hint never wraps, it is cut with an
 * ellipsis instead. MUI measures the box's height from a hidden copy holding
 * the hint, so without this a narrow phone opened on a two-line box.
 */
const ONE_LINE_SX = { whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' } as const;

/**
 * The message box: attach, text, voice and send in ONE rounded bar, as in every
 * chat app. Enter sends, Shift+Enter breaks a line. While there is nothing to
 * send the mic is the only action on the right, which leaves the hint its line.
 * Native twin: AskComposer.
 */
export default function Composer(props: Readonly<Props>) {
  const { streaming, sending, maxChars, maxAttachments, voiceEnabled, voiceOff = false, recording, transcribing } = props;
  const { t } = useTranslation();
  const [text, setText] = useState('');
  const [files, setFiles] = useState<AskDuncitAttachmentView[]>([]);
  const [error, setError] = useState<string | null>(null);
  const { upload, uploading } = useImagekitUpload();
  const gate = useAttachmentGate();
  const fileRef = useRef<HTMLInputElement | null>(null);
  const busy = sending || uploading || transcribing;
  const tooLong = text.length > maxChars;
  const hasContent = Boolean(text.trim()) || files.length > 0;
  const showSend = !streaming && (hasContent || sending || !voiceEnabled);

  const send = () => {
    if (!hasContent || busy || tooLong || streaming) return;
    props.onSend(text.trim(), files);
    setText('');
    setFiles([]);
  };

  const onKey = (e: KeyboardEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      send();
    }
  };

  const pick = async (file: File | undefined) => {
    if (!file) return;
    const refused = gate(file);
    if (refused) {
      setError(refused);
      return;
    }
    setError(null);
    try {
      const url = await upload(file, '/ask-duncit');
      if (url) setFiles((prev) => [...prev, { url, kind: kindOf(file.type), name: file.name, mime: file.type, size: file.size }].slice(0, maxAttachments));
    } catch {
      setError(t('askDuncit.composer.uploadFailed'));
    }
  };

  const toggleMic = async () => {
    if (voiceOff && !recording) {
      raiseAiLimit(aiSwitchedOffNotice());
      return;
    }
    const voice = { start: props.onRecordStart, stop: props.onRecordStop };
    const failed = await toggleAskDuncitMic(recording, voice, (heard) => setText((prev) => appendHeard(prev, heard)));
    if (failed) setError(t(failed));
  };

  return (
    <Stack sx={{ px: 2, pt: 1, pb: 1, gap: 1 }} data-testid="ask-duncit-composer">
      {error && <Chip role="alert" size="small" color="error" label={error} onDelete={() => setError(null)} sx={{ alignSelf: 'flex-start', maxWidth: '100%' }} />}
      {files.length > 0 && (
        <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 0.75 }}>
          {files.map((file) => (
            <Chip key={file.url} size="small" icon={<AttachFileIcon />} label={file.name} sx={{ maxWidth: '100%' }} onDelete={() => setFiles((prev) => prev.filter((f) => f.url !== file.url))} />
          ))}
        </Stack>
      )}
      <Stack
        direction="row"
        data-testid="ask-duncit-bar"
        sx={{
          alignItems: 'flex-end',
          p: 0.5,
          border: 1,
          borderColor: tooLong ? 'error.main' : 'divider',
          borderRadius: 1.75,
          bgcolor: 'background.paper',
          transition: 'border-color 160ms ease',
          '&:focus-within': { borderColor: tooLong ? 'error.main' : 'primary.main' },
        }}
      >
        {maxAttachments > 0 && (
          <>
            <input ref={fileRef} type="file" hidden accept={ACCEPT} onChange={(e) => { const file = e.target.files?.[0]; e.target.value = ''; pick(file).catch(() => undefined); }} />
            <DuncitIconButton sx={CONTROL_SX} aria-label={t('askDuncit.composer.attach')} disabled={busy || files.length >= maxAttachments} onClick={() => fileRef.current?.click()}>
              {uploading ? <CircularProgress size={18} /> : <AttachFileIcon />}
            </DuncitIconButton>
          </>
        )}
        <InputBase
          fullWidth
          multiline
          maxRows={5}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={onKey}
          placeholder={t(recording ? 'askDuncit.voice.listening' : 'askDuncit.composer.placeholder')}
          error={tooLong}
          sx={{ flex: 1, minWidth: 0, minHeight: 44, px: 1, py: 1.25, '& textarea': text ? undefined : ONE_LINE_SX }}
          slotProps={{
            input: {
              'aria-label': t('askDuncit.composer.label'),
              'aria-describedby': tooLong ? 'ask-duncit-too-long' : undefined,
              'data-testid': 'ask-duncit-input',
            } as Record<string, unknown>,
          }}
        />
        {voiceEnabled && (
          <DuncitIconButton
            sx={voiceOff ? { ...CONTROL_SX, color: 'action.disabled' } : CONTROL_SX}
            // Not `disabled`: it stays in the tab order, and pressing it explains.
            aria-disabled={voiceOff || undefined}
            aria-label={t(recording ? 'askDuncit.voice.stop' : 'askDuncit.voice.start')}
            aria-pressed={recording}
            color={recording ? 'error' : 'default'}
            disabled={transcribing}
            onClick={() => { toggleMic().catch(() => undefined); }}
          >
            {transcribing ? <CircularProgress size={18} /> : <MicNoneOutlinedIcon />}
          </DuncitIconButton>
        )}
        {streaming && (
          <DuncitIconButton data-testid="ask-duncit-stop" sx={{ ...CONTROL_SX, ...SEND_BUTTON_SX }} aria-label={t('askDuncit.composer.stop')} onClick={props.onStop}>
            <StopRoundedIcon />
          </DuncitIconButton>
        )}
        {showSend && (
          <DuncitIconButton data-testid="ask-duncit-send" sx={{ ...CONTROL_SX, ...SEND_BUTTON_SX }} aria-label={t('askDuncit.composer.send')} disabled={busy || tooLong || !hasContent} onClick={send}>
            {sending ? <CircularProgress size={18} color="inherit" /> : <SendRoundedIcon />}
          </DuncitIconButton>
        )}
      </Stack>
      {tooLong && (
        <FormHelperText id="ask-duncit-too-long" error sx={{ m: 0 }}>
          {t('askDuncit.composer.tooLong')}
        </FormHelperText>
      )}
    </Stack>
  );
}
