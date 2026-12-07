import { Box, Divider, Stack, Typography } from '@mui/material';
import { ChatModelPicker, useChatModelChoice, useTranslation } from '@duncit/shell';
import { ReelChatForm } from '../../../../forms/reel-chat';
import type { ReelProject } from '../../types';
import type { ReelActions } from '../useReelActions';
import ChatTranscript from './ChatTranscript';
import { useReelChat } from './useReelChat';
import { useSavedPrompts } from './useSavedPrompts';

/** The pick is remembered on this browser, so the studio opens on the model last used. */
export const REEL_CHAT_MODEL_KEY = 'reel-studio.chat-model';

interface Props {
  project: ReelProject;
  actions: ReelActions;
}

/**
 * The right pane: the conversation that edits the reel.
 *
 * Every request goes to the editor with the reel as it stands, and comes back
 * as the reel as it should be — so the chat is the edit history too, and any
 * reply that changed the reel can put its version back. Who answers is picked
 * above the composer: provider, then one of its live models, then an effort.
 */
export default function ChatPanel({ project, actions }: Readonly<Props>) {
  const { t } = useTranslation();
  const chat = useReelChat(project.id);
  const savedPrompts = useSavedPrompts();
  const [choice, setChoice] = useChatModelChoice(REEL_CHAT_MODEL_KEY);

  return (
    <Stack component="section" aria-labelledby="reel-chat-title" sx={{ height: '100%', minHeight: 0 }} data-testid="reel-chat-panel">
      <Box sx={{ px: 2, pt: 1.5, pb: 1 }}>
        <Typography id="reel-chat-title" variant="subtitle2" component="h2" sx={{ fontWeight: 700 }}>
          {t('ai.reels.chat.title')}
        </Typography>
        <Typography variant="caption" sx={{ color: 'text.secondary', display: 'block' }}>
          {t('ai.reels.chat.hint')}
        </Typography>
      </Box>
      <Divider />
      <Box sx={{ flex: 1, minHeight: 0, overflowY: 'auto' }}>
        <ChatTranscript messages={project.messages} assets={project.assets} pending={chat.pending} onRestore={actions.restoreVersion} />
      </Box>
      <Divider />
      <Box sx={{ px: 1.5, pt: 1.5 }}>
        <ChatModelPicker value={choice} onChange={setChoice} disabled={chat.sending} />
      </Box>
      <ReelChatForm busy={chat.sending} savedPrompts={savedPrompts} onSend={(text, images) => chat.send(text, images, choice)} />
    </Stack>
  );
}
