import { useRef, useState, type KeyboardEvent } from 'react';
import { Box, Chip, CircularProgress, FormHelperText, InputBase, Stack, Typography } from '@mui/material';
import AttachFileIcon from '@mui/icons-material/AttachFile';
import StopRoundedIcon from '@mui/icons-material/StopRounded';
import SendRoundedIcon from '@mui/icons-material/SendRounded';
import { DuncitIconButton } from '@duncit/buttons';
import { aiSwitchedOffNotice, DICTATION_KEYS, raiseAiLimit, restoreUnsentAskDuncit, startAskDuncitDictation, type AskDuncitAttachmentView, type DictationControls } from '@duncit/utils';
import { useImagekitUpload } from '../../utils/imagekit';
import { useAttachmentGate } from '../../utils/uploadLimits';
import { useTranslation } from '../../i18n/useTranslation';
import { SEND_BUTTON_SX } from '../support-chat/calmStyles';
import ComposerDictation from './ComposerDictation';
import ComposerMic from './ComposerMic';
import { AIRY } from '../../components/ui-standard/layout';

interface Props {
  streaming: boolean;
  sending: boolean;
  maxChars: number;
  maxAttachments: number;
  voiceEnabled: boolean;
  /** AI is switched off for the person: the mic looks off, and pressing it says why. */
  voiceOff?: boolean;
  /** The microphone: while it listens the bar shows a live wave instead of the box. */
  dictation: DictationControls;
  onSend: (text: string, attachments: AskDuncitAttachmentView[]) => void | Promise<boolean>;
  onStop: () => void;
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
 * While somebody speaks the bar becomes a live wave. Native twin: AskComposer.
 */
export default function Composer(props: Readonly<Props>) {
  const { streaming, sending, maxChars, maxAttachments, voiceEnabled, voiceOff = false, dictation } = props;
  const { t } = useTranslation();
  const [text, setText] = useState('');
  const [files, setFiles] = useState<AskDuncitAttachmentView[]>([]);
  const [error, setError] = useState<string | null>(null);
  const { upload, uploading } = useImagekitUpload();
  const gate = useAttachmentGate();
  const fileRef = useRef<HTMLInputElement | null>(null);
  const speaking = dictation.phase === 'LISTENING';
  /** The words are still being read: the box is free, only the mic waits. */
  const reading = dictation.phase === 'READING';
  const busy = sending || uploading || speaking;
  const tooLong = text.length > maxChars;
  const hasContent = Boolean(text.trim()) || files.length > 0;
  const showSend = !streaming && (hasContent || sending || !voiceEnabled);

  /** A message the server never took goes back in the box; anything typed or attached since wins. */
  const restore = (typed: string, held: AskDuncitAttachmentView[]) => () => {
    setText((now) => now || typed);
    setFiles((now) => (now.length ? now : held));
  };

  const send = () => {
    if (!hasContent || busy || tooLong || streaming) return;
    restoreUnsentAskDuncit(props.onSend(text.trim(), files), restore(text, files));
    setText('');
    setFiles([]);
  };
  /** What was said, sent at once; while an answer is still coming, or when too long, it waits in the box instead. */
  const sendSpoken = (spoken: string) => {
    if (streaming || sending || uploading || spoken.length > maxChars) {
      setText(spoken);
      return;
    }
    restoreUnsentAskDuncit(props.onSend(spoken, files), restore(spoken, files));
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

  const startMic = async () => {
    if (voiceOff) {
      raiseAiLimit(aiSwitchedOffNotice());
      return;
    }
    const failed = await startAskDuncitDictation(dictation.start);
    if (failed) setError(t(failed));
  };

  return (
    <Stack sx={{ px: AIRY.gutter, pt: 1, pb: 1, gap: 1 }} data-testid="ask-duncit-composer">
      {reading && <Typography role="status" variant="caption" color="text.secondary" data-testid="ask-duncit-reading">{t(DICTATION_KEYS.reading)}</Typography>}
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
          p: '5px',
          border: 1,
          borderColor: tooLong ? 'error.main' : 'divider',
          borderRadius: '28px',
          bgcolor: 'background.paper',
          transition: 'border-color 160ms ease',
          '&:focus-within': { borderColor: tooLong ? 'error.main' : 'primary.main' },
        }}
      >
        {speaking && <ComposerDictation dictation={dictation} typed={text.trim()} setText={setText} send={sendSpoken} onError={setError} />}
        {/* Hidden, not removed, while speaking: what was typed stays. */}
        <Box sx={{ display: speaking ? 'none' : 'contents' }}>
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
            placeholder={t('askDuncit.composer.placeholder')}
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
          {voiceEnabled && <ComposerMic dictation={dictation} off={voiceOff} disabled={reading} micSx={showSend || streaming ? CONTROL_SX : { ...CONTROL_SX, ...SEND_BUTTON_SX }} onStart={() => { startMic().catch(() => undefined); }} />}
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
        </Box>
      </Stack>
      {tooLong && (
        <FormHelperText id="ask-duncit-too-long" error sx={{ m: 0 }}>
          {t('askDuncit.composer.tooLong')}
        </FormHelperText>
      )}
    </Stack>
  );
}
