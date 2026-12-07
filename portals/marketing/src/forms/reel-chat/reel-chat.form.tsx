import { useMemo, useState, type KeyboardEvent } from 'react';
import { useForm, useWatch, type Resolver } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Box, Stack, Tooltip } from '@mui/material';
import AddPhotoAlternateOutlinedIcon from '@mui/icons-material/AddPhotoAlternateOutlined';
import BookmarkAddOutlinedIcon from '@mui/icons-material/BookmarkAddOutlined';
import type { AiPrompt } from '@duncit/ai-prompts';
import { DuncitIconButton } from '@duncit/buttons';
import { RhfTextField } from '@duncit/forms';
import MediaPickerDialog from '@duncit/media-picker';
import { ChatMicButton, ChatSendButton, ChatVoiceStrip, formTextSetter, useChatVoice, useTranslation } from '@duncit/shell';
import SavedPromptsMenu from '../../pages/reels/studio/chat/SavedPromptsMenu';
import { MAX_ATTACHMENTS, MAX_REQUEST_LENGTH, REEL_UPLOAD_FOLDER } from '../../pages/reels/types';
import { ReelPromptForm, type ReelPromptFormValues } from '../reel-prompt';
import ReelChatAttachments from './ReelChatAttachments';
import { buildReelChatSchema, reelChatInitialValues, type ReelChatFormProps, type ReelChatFormValues } from './reel-chat.types';

/**
 * The chat composer: what to change — typed or spoken — the pictures to change
 * it with, and the saved requests.
 *
 * Pictures are uploaded when they are picked, not when the message is sent, so
 * a slow upload is waited for while the operator is still typing — and sending
 * is then one fast call that cannot fail half-way through a file.
 */
export default function ReelChatForm({ busy, savedPrompts, onSend }: Readonly<ReelChatFormProps>) {
  const { t } = useTranslation();
  const schema = useMemo(() => buildReelChatSchema(t), [t]);
  const { control, handleSubmit, reset, setValue, getValues, setFocus, formState } = useForm<ReelChatFormValues, unknown, ReelChatFormValues>({
    defaultValues: reelChatInitialValues,
    resolver: zodResolver(schema) as unknown as Resolver<ReelChatFormValues, unknown, ReelChatFormValues>,
    mode: 'onChange',
  });
  const text = useWatch({ control, name: 'text' });
  const [images, setImages] = useState<string[]>([]);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [saveOpen, setSaveOpen] = useState(false);
  const room = MAX_ATTACHMENTS - images.length;
  const putText = (next: string) => setValue('text', next, { shouldValidate: true, shouldDirty: true });

  const deliver = async (message: string) => {
    const sent = await onSend(message, images);
    if (!sent) return false;
    reset(reelChatInitialValues);
    setImages([]);
    return true;
  };

  const submit = handleSubmit(async (values) => {
    // A turn already with the editor is not sent twice, whichever way submit was reached.
    if (busy) return;
    await deliver(values.text);
  });

  /** Spoken words go at once; while the editor is busy, or when too long, they wait in the box instead. */
  const sendSpoken = (spoken: string) => {
    const message = spoken.trim();
    if (busy || message.length > MAX_REQUEST_LENGTH) {
      putText(spoken);
      return;
    }
    deliver(message)
      .then((sent) => {
        if (!sent) putText(spoken);
      })
      .catch(() => putText(spoken));
  };
  const voice = useChatVoice({ text, setText: formTextSetter(() => getValues('text'), putText), send: sendSpoken });

  // Enter sends, Shift+Enter breaks the line — what every chat box does.
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing) return;
    event.preventDefault();
    if (!busy) submit().catch(() => undefined);
  };

  const attach = (urls: string[]) => setImages((held) => [...new Set([...held, ...urls])].slice(0, MAX_ATTACHMENTS));

  const fillFromPrompt = (prompt: AiPrompt) => {
    putText(prompt.content);
    setFocus('text');
  };

  const savePrompt = async (values: ReelPromptFormValues) => {
    if (await savedPrompts.save(values)) setSaveOpen(false);
  };

  return (
    <>
      <form noValidate onSubmit={submit} data-testid="reel-chat-form">
        <Stack spacing={1} sx={{ p: 1.5 }}>
          <ReelChatAttachments images={images} onRemove={(url) => setImages((held) => held.filter((item) => item !== url))} />
          <ChatVoiceStrip voice={voice} />
          {/* Hidden, not removed, while speaking: what was typed stays, with its caret. */}
          <Box sx={{ display: voice.speaking ? 'none' : 'block' }}>
            <RhfTextField
              control={control}
              name="text"
              label={t('ai.reels.chat.composerLabel')}
              placeholder={t('ai.reels.chat.composerPlaceholder')}
              hint={t('ai.reels.chat.composerHint')}
              multiline
              minRows={2}
              maxRows={8}
              size="small"
              onKeyDown={onKeyDown}
              slotProps={{ htmlInput: { 'data-testid': 'reel-chat-text' } }}
            />
          </Box>
          <Stack direction="row" sx={{ alignItems: 'center', gap: 0.5 }}>
            <Tooltip title={t('ai.reels.chat.attach')}>
              <span>
                <DuncitIconButton size="small" aria-label={t('ai.reels.chat.attach')} disabled={busy || room <= 0} onClick={() => setPickerOpen(true)} data-testid="reel-chat-attach">
                  <AddPhotoAlternateOutlinedIcon fontSize="small" />
                </DuncitIconButton>
              </span>
            </Tooltip>
            <SavedPromptsMenu prompts={savedPrompts.prompts} disabled={busy} onUse={fillFromPrompt} onDelete={savedPrompts.remove} />
            <Tooltip title={t('ai.reels.prompts.saveCurrent')}>
              <span>
                <DuncitIconButton size="small" aria-label={t('ai.reels.prompts.saveCurrent')} disabled={text.trim() === ''} onClick={() => setSaveOpen(true)} data-testid="reel-chat-save-prompt">
                  <BookmarkAddOutlinedIcon fontSize="small" />
                </DuncitIconButton>
              </span>
            </Tooltip>
            <Stack direction="row" sx={{ ml: 'auto', alignItems: 'center', gap: 0.75 }}>
              <ChatMicButton voice={voice} disabled={voice.speaking} />
              <ChatSendButton canSend={formState.isValid && !voice.speaking} sending={busy} testId="reel-chat-send" />
            </Stack>
          </Stack>
        </Stack>
      </form>
      {/* Siblings of the form, never children: a dialog is portalled in the DOM
          but still a descendant in React's tree, so a submit inside it would
          bubble up and send the chat message as well. */}
      <MediaPickerDialog
        open={pickerOpen}
        onClose={() => setPickerOpen(false)}
        onPicked={(url) => attach([url])}
        onPickedMany={attach}
        max={Math.max(1, room)}
        accept="image/*"
        orientation="portrait"
        folder={REEL_UPLOAD_FOLDER}
        surface="PORTALS"
        title={t('ai.reels.chat.attachTitle')}
      />
      <ReelPromptForm open={saveOpen} content={text} submitting={savedPrompts.saving} onClose={() => setSaveOpen(false)} onSubmit={savePrompt} />
    </>
  );
}
