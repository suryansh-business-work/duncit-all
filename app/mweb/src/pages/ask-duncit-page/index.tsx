import { useCallback, useState } from 'react';
import { Alert, CircularProgress, Stack } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { useAiSwitchedOff } from '@duncit/user-context';
import { askOrbVoiceState, unavailableKey, type AskDuncitAttachmentView } from '@duncit/utils';
import { useTranslation } from '../../i18n/useTranslation';
import { useGoBack } from '../../hooks/useGoBack';
import { useUserInfo } from '../../user-info/useUserInfo';
import AskBackButton from './AskBackButton';
import AskDuncitHeader from './AskDuncitHeader';
import Composer from './Composer';
import HandoverDialog from './HandoverDialog';
import HistoryDrawer from './HistoryDrawer';
import MessageList from './MessageList';
import SuggestionCards from './SuggestionCards';
import { askGroundSx } from './askSurface';
import { AlertsBar, EmptyState, SuggestionBubbles } from './Suggestions';
import { useAskDuncit } from './useAskDuncit';
import { useVoice } from './useVoice';
import { AIRY } from '../../components/ui-standard/layout';

/**
 * Ask Duncit — the role-based assistant (menu › Ask Duncit). What it may see
 * and do is decided on the server for the person's role; this page renders the
 * conversation and sends what the person asks. Native twin: AskDuncitScreen.
 */
export default function AskDuncitPage() {
  const { t } = useTranslation();
  const ai = useAskDuncit();
  const goBack = useGoBack();
  const { me } = useUserInfo();
  const voice = useVoice(ai.bootstrap?.role_key ?? 'MEMBER');
  const voiceOff = useAiSwitchedOff();
  const [historyOpen, setHistoryOpen] = useState(false);
  const [handoverOpen, setHandoverOpen] = useState(false);
  const [pinKey, setPinKey] = useState(0);
  const { bootstrap, thread } = ai;

  const send = useCallback(
    (text: string, attachments: AskDuncitAttachmentView[] = []) => {
      setPinKey((n) => n + 1);
      // Never rejects: false says the message was not taken, so the composer keeps it.
      return ai.send(text, attachments);
    },
    [ai]
  );
  const speak = useCallback(
    (id: string, text: string) => {
      voice.speak(id, text).catch(() => undefined);
    },
    [voice]
  );

  if (ai.bootstrapLoading && !bootstrap) {
    return (
      <Stack sx={{ alignItems: 'flex-start', py: 1 }}>
        <AskBackButton onClick={goBack} />
        <CircularProgress aria-label={t('askDuncit.loading')} sx={{ alignSelf: 'center', mt: 4 }} />
      </Stack>
    );
  }
  if (ai.bootstrapError && !bootstrap) {
    return (
      <Stack sx={{ alignItems: 'flex-start', py: 1 }}>
        <AskBackButton onClick={goBack} />
        <Alert severity="error" sx={{ m: 2 }} action={<DuncitButton color="inherit" size="small" onClick={() => { ai.retryBootstrap().catch(() => undefined); }}>{t('askDuncit.retry')}</DuncitButton>}>
        {t('askDuncit.errors.INTERNAL')}
      </Alert>
      </Stack>
    );
  }

  const available = Boolean(bootstrap?.available);
  const streaming = Boolean(thread.streamingId);
  const features = bootstrap?.features;

  const suggestions = bootstrap?.suggestions ?? [];
  const started = thread.messages.length > 0;

  return (
    // Full height and edge to edge, like a chat room: the page region's gutter is
    // given back here, and every part keeps the same 16px of its own.
    // The shell's top gutter is given back too, so the ground reaches the top.
    <Stack data-testid="ask-duncit-page" sx={[{ height: (theme) => `calc(100% + ${theme.spacing(2)})`, minHeight: 0, mx: -AIRY.gutter, mt: -2, pt: 1 }, askGroundSx]}>
      <AskDuncitHeader
        roleKey={bootstrap?.role_key ?? null}
        showHistory={Boolean(features?.chat_history)}
        canHandOver={Boolean(features?.handover && thread.conversationId)}
        onHistory={() => setHistoryOpen(true)}
        onNew={ai.newConversation}
        onHandOver={() => setHandoverOpen(true)}
      />
      {available ? (
        <>
          <AlertsBar alerts={bootstrap?.alerts ?? []} onAsk={send} />
          {ai.loadError && <Alert severity="error" sx={{ mx: AIRY.gutter, mt: 1.5 }}>{t('askDuncit.errors.INTERNAL')}</Alert>}
          <MessageList
            messages={thread.messages}
            hasMore={thread.hasMore}
            loadingOlder={ai.loading}
            pinKey={pinKey}
            canRollback={Boolean(features?.rollback)}
            voice={Boolean(features?.voice)}
            speakingId={voice.speakingId}
            empty={
              <EmptyState name={me?.first_name} orb={askOrbVoiceState(voice.dictation.phase)}>
                <SuggestionCards suggestions={suggestions} disabled={ai.sending} onPick={send} />
              </EmptyState>
            }
            onLoadOlder={() => { ai.loadOlder().catch(() => undefined); }}
            onDecide={(id, approve) => { ai.decide(id, approve).catch(() => undefined); }}
            onRollback={(id) => { ai.rollback(id).catch(() => undefined); }}
            onRate={(id, rating) => { ai.rate(id, rating).catch(() => undefined); }}
            onSpeak={speak}
          />
          {started && !streaming && <SuggestionBubbles layout="scroll" suggestions={suggestions} disabled={ai.sending} onPick={send} />}
          <Composer
            streaming={streaming}
            sending={ai.sending}
            maxChars={bootstrap?.limits.max_input_chars ?? 4000}
            maxAttachments={features?.uploads ? bootstrap?.limits.max_attachments ?? 0 : 0}
            voiceEnabled={Boolean(features?.voice)}
            voiceOff={voiceOff}
            dictation={voice.dictation}
            onSend={send}
            onStop={ai.stop}
          />
        </>
      ) : (
        <Alert severity="info" sx={{ m: 2 }} data-testid="ask-duncit-unavailable">
          {t(unavailableKey(bootstrap?.unavailable_reason))}
        </Alert>
      )}
      <HistoryDrawer open={historyOpen} activeId={thread.conversationId} showMemory={Boolean(features?.memory)} onClose={() => setHistoryOpen(false)} />
      <HandoverDialog open={handoverOpen} busy={ai.handingOver} onClose={() => setHandoverOpen(false)} onSubmit={ai.handover} />
    </Stack>
  );
}
