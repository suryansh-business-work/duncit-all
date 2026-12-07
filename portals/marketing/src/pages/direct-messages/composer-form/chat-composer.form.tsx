import { useMemo, useState, type KeyboardEvent } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Box, Stack, Tooltip, Typography } from '@mui/material';
import AutoAwesomeIcon from '@mui/icons-material/AutoAwesome';
import PlaceIcon from '@mui/icons-material/Place';
import { DuncitButton, DuncitIconButton } from '@duncit/buttons';
import { RhfTextField } from '@duncit/forms';
import { useTranslation } from '@duncit/app-settings';
import { ChatMicButton, ChatSendButton, ChatVoiceStrip, formTextSetter, useChatVoice } from '@duncit/shell';
import { BlanksDialog } from '../blanks-form';
import { LocationDialog } from '../location-form';
import { ReplyOptionsDialog } from '../reply-options-form';
import AttachButton from './AttachButton';
import EmojiPicker from './EmojiPicker';
import Pending from './Pending';
import { blankComposer, chatComposerSchema, composerInput, type ChatComposerFormProps, type ChatComposerValues } from './chat-composer.types';
import { useAttachment } from './useAttachment';
import { useComposerDialogs } from './useComposerDialogs';

/** The message box: words (typed or spoken), emoji, one file and a place, or the AI's draft to edit. Enter sends; Shift+Enter is a new line. Nothing left blank goes out unasked. */
export default function ChatComposerForm({ max, rules, busy, suggesting, detected, onSuggest, onSend }: Readonly<ChatComposerFormProps>) {
  const { t } = useTranslation();
  const schema = useMemo(() => chatComposerSchema(t, max), [t, max]);
  const { control, handleSubmit, reset, setValue, getValues } = useForm<ChatComposerValues>({ defaultValues: blankComposer(), resolver: zodResolver(schema) });
  const [placing, setPlacing] = useState(false);
  const [text, attachment, location] = useWatch({ control, name: ['text', 'attachment', 'location'] });
  const file = useAttachment(rules, (ready) => setValue('attachment', ready, { shouldValidate: true }));
  const putText = (next: string) => setValue('text', next, { shouldValidate: true, shouldDirty: true });

  const dialogs = useComposerDialogs({
    onSuggest,
    place: (text) => setValue('text', text, { shouldValidate: true }),
    deliver: async (text, asWritten) => {
      const content = composerInput({ ...getValues(), text });
      if (await onSend(asWritten ? { ...content, allow_placeholders: true } : content)) reset(blankComposer());
    },
  });
  const send = handleSubmit(({ text }) => dialogs.send(text));
  /** Spoken words go in the box and out as if Send were pressed; while a send or an upload is out, or when too long, they stay in the box. */
  const sendSpoken = (spoken: string) => {
    putText(spoken);
    if (!busy && !file.uploading) send().catch(() => undefined);
  };
  const voice = useChatVoice({ text, setText: formTextSetter(() => getValues('text'), putText), send: sendSpoken });
  const canSend = (text.trim() !== '' || attachment !== null || location !== null) && !file.uploading && !voice.speaking;
  const onKeyDown = (event: KeyboardEvent) => {
    // While an input method is composing, Enter picks the word, it does not send.
    if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing || busy || file.uploading) return;
    event.preventDefault();
    send().catch(() => undefined);
  };

  return (
    <form noValidate onSubmit={send} data-testid="chat-composer">
      <Stack spacing={1}>
        <Pending
          attachment={attachment}
          location={location}
          uploading={file.uploading}
          progress={file.progress}
          onRemoveAttachment={() => setValue('attachment', null)}
          onRemoveLocation={() => setValue('location', null)}
        />
        <ChatVoiceStrip voice={voice} />
        {/* Hidden, not removed, while speaking: what was typed stays, with its caret. */}
        <Box sx={{ display: voice.speaking ? 'none' : 'block' }}>
          <RhfTextField control={control} name="text" label={t('marketing.chats.message')} hint={t('marketing.chats.messageHint', { vars: { max } })} multiline maxRows={6} onKeyDown={onKeyDown} />
        </Box>
        <Stack direction="row" spacing={0.5} useFlexGap sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
          <EmojiPicker onPick={(emoji) => setValue('text', getValues('text') + emoji, { shouldValidate: true })} />
          <AttachButton rules={rules} disabled={busy || file.uploading} onPick={file.pick} />
          <Tooltip title={t('marketing.chats.location')}>
            <DuncitIconButton aria-label={t('marketing.chats.location')} onClick={() => setPlacing(true)} data-testid="chat-location">
              <PlaceIcon />
            </DuncitIconButton>
          </Tooltip>
          <Typography variant="caption" color="text.secondary" sx={{ flex: 1 }}>
            {t('marketing.chats.linksTracked')}
          </Typography>
          <DuncitButton variant="outlined" startIcon={<AutoAwesomeIcon />} onClick={dialogs.ask} loading={suggesting} data-testid="chat-suggest">
            {t('marketing.inbox.suggest')}
          </DuncitButton>
          <ChatMicButton voice={voice} disabled={voice.speaking} />
          <ChatSendButton canSend={canSend} sending={busy} testId="chat-send" />
        </Stack>
      </Stack>
      {dialogs.asking && <ReplyOptionsDialog purpose="SUGGEST" detected={detected} busy={suggesting} {...dialogs.asking} />}
      {dialogs.dialog && <BlanksDialog max={max} {...dialogs.dialog} />}
      {placing && (
        <LocationDialog
          onCancel={() => setPlacing(false)}
          onSubmit={(place) => {
            setValue('location', place, { shouldValidate: true });
            setPlacing(false);
          }}
        />
      )}
    </form>
  );
}
