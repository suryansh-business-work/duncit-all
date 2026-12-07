import { useState, type KeyboardEvent } from 'react';
import { IconButton, InputBase, Paper, Stack, Tooltip, Typography } from '@mui/material';
import SendIcon from '@mui/icons-material/Send';
import StopCircleIcon from '@mui/icons-material/StopCircle';
import { useTranslation } from '@duncit/app-settings';
import { notifyError } from '@duncit/dialogs';
import { DictationBar, useDictation } from '@duncit/ui';
import { dictationLanguage, endDictation, type DictationBox, type DictationEnd } from '@duncit/utils';
import { intelLog } from '../../../lib/logger';
import { transcribeAudio } from '../../../lib/rest';
import type { IntelModel } from '../../../graphql/chat';
import { AttachButton, AttachmentTray } from './AttachmentTray';
import ComposerControls, { type ComposerSettings } from './ComposerControls';
import { useChatAttachments } from './useChatAttachments';

/** The longest question the server accepts (INTEL_LIMITS.maxMessageChars). */
export const MAX_MESSAGE_CHARS = 12_000;

interface Props {
  settings: ComposerSettings;
  onSettings: (next: ComposerSettings) => void;
  models: IntelModel[];
  defaultModel: string;
  deepThinkModel: string;
  environments: string[];
  allowedSources: string[];
  busy: boolean;
  streaming: boolean;
  draft: string;
  /** The draft, or how to change it (the state setter): a late spoken word must not undo an edit. */
  onDraft: DictationBox['setText'];
  /** The question and the ids of the images / PDFs attached to it. */
  onSend: (text: string, attachmentIds: string[]) => void;
  onStop: () => void;
  /** Upload limits from Settings › Media & Uploads. */
  uploadMaxMb: number;
  uploadTypes: readonly string[];
}

/**
 * The input: Enter sends, Shift+Enter breaks the line; images and PDFs can be
 * attached; Stop while an answer streams. A spoken question turns the box into
 * a live wave until it is thrown away, put in the box, or sent.
 */
export default function Composer(props: Readonly<Props>) {
  const { settings, onSettings, models, defaultModel, deepThinkModel, environments, allowedSources, busy, streaming, draft, onDraft, onSend, onStop, uploadMaxMb, uploadTypes } = props;
  const { t, locale } = useTranslation();
  const [focused, setFocused] = useState(false);
  const files = useChatAttachments({ maxMb: uploadMaxMb, types: uploadTypes });
  const text = draft.trim();
  const tooLong = draft.length > MAX_MESSAGE_CHARS;
  const ready = !files.uploading && !busy && !streaming;
  const canSend = (text.length > 0 || files.ids.length > 0) && ready && !tooLong;
  const dictation = useDictation(transcribeAudio, { lang: dictationLanguage(locale) });

  const submit = () => {
    if (!canSend) return;
    onSend(text || t('intel.composer.attachmentsOnly'), files.ids);
    onDraft('');
    files.clear();
  };
  /** A spoken question goes at once; while an answer is still coming, or when too long, it waits in the box instead. */
  const sendSpoken = (spoken: string) => {
    if (!ready || spoken.length > MAX_MESSAGE_CHARS) {
      onDraft(spoken);
      return;
    }
    onSend(spoken, files.ids);
    files.clear();
  };
  const endSpeaking = async (end: DictationEnd) => {
    try {
      const heard = await endDictation(end, dictation, { typed: draft.trim(), setText: onDraft, send: sendSpoken });
      if (!heard) notifyError(t('intel.composer.micNothing'));
    } catch (error) {
      intelLog.warn('/', 'Dictation', { error });
      notifyError(t('intel.composer.micFailed'));
    }
  };
  const dictationLabels = {
    cancel: t('intel.composer.micCancel'),
    done: t('intel.composer.micDone'),
    send: t('intel.composer.micSend'),
    listening: t('intel.composer.micListening'),
    reading: t('intel.composer.micReading'),
  };
  const speaking = dictation.phase === 'LISTENING';
  /** The words are still being read: the box is free, only the mic waits. */
  const reading = dictation.phase === 'READING';
  const onKeyDown = (e: KeyboardEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      submit();
    }
  };

  return (
    <Paper variant="outlined" sx={{ p: 1, borderRadius: 3, borderColor: focused ? 'primary.main' : 'divider', transition: 'border-color .2s, box-shadow .2s', boxShadow: focused ? 3 : 0 }}>
      <AttachmentTray items={files.items} onRemove={files.remove} />
      {speaking ? (
        <DictationBar
          levels={dictation.levels}
          heard={dictation.heard}
          labels={dictationLabels}
          onEnd={(end) => {
            endSpeaking(end).catch(() => undefined);
          }}
        />
      ) : null}
      {reading ? (
        <Typography role="status" variant="caption" color="text.secondary" sx={{ px: 1 }} data-testid="intel-mic-reading">
          {dictationLabels.reading}
        </Typography>
      ) : null}
      {/* Hidden, not removed, while speaking: what was typed stays, with its caret. */}
      <Stack direction="row" spacing={0.5} sx={{ alignItems: 'flex-end', px: 0.5, display: speaking ? 'none' : 'flex' }}>
        <AttachButton accept={files.accept} disabled={files.full || busy || streaming} onFiles={files.add} />
        <InputBase
          multiline
          maxRows={8}
          fullWidth
          value={draft}
          onChange={(e) => onDraft(e.target.value)}
          onKeyDown={onKeyDown}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          onPaste={(e) => {
            if (e.clipboardData.files.length > 0) files.add(e.clipboardData.files);
          }}
          placeholder={t('intel.composer.placeholder')}
          inputProps={{ 'aria-label': t('intel.composer.placeholder'), maxLength: MAX_MESSAGE_CHARS + 1 }}
          sx={{ py: 1, fontSize: '0.95rem' }}
          error={tooLong}
        />
        {streaming ? (
          <Tooltip title={t('intel.composer.stop')}>
            <IconButton aria-label={t('intel.composer.stop')} onClick={onStop} color="primary">
              <StopCircleIcon />
            </IconButton>
          </Tooltip>
        ) : (
          <Tooltip title={t('intel.composer.send')}>
            <span>
              <IconButton aria-label={t('intel.composer.send')} onClick={submit} disabled={!canSend} sx={{ bgcolor: canSend ? 'primary.main' : 'action.disabledBackground', color: 'primary.contrastText', '&:hover': { bgcolor: 'primary.dark' } }}>
                <SendIcon fontSize="small" />
              </IconButton>
            </span>
          </Tooltip>
        )}
      </Stack>
      <ComposerControls value={settings} onChange={onSettings} models={models} defaultModel={defaultModel} deepThinkModel={deepThinkModel} environments={environments} allowedSources={allowedSources} mic={dictation} disabled={busy || streaming || speaking} micBusy={reading} />
    </Paper>
  );
}
