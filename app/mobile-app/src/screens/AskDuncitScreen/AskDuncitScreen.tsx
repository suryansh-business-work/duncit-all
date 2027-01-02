import { useCallback, useState } from 'react';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Text, YStack } from 'tamagui';
import { askOrbVoiceState, unavailableKey, type AskDuncitAttachmentView } from '@duncit/utils';

import { AskComposer } from '@/components/ask-duncit/AskComposer';
import { AskGround } from '@/components/ask-duncit/AskGround';
import { AskHandoverSheet } from '@/components/ask-duncit/AskHandoverSheet';
import { AskHeader } from '@/components/ask-duncit/AskHeader';
import { AskHistorySheet } from '@/components/ask-duncit/AskHistorySheet';
import { AskMessageList } from '@/components/ask-duncit/AskMessageList';
import { AskSuggestionCards } from '@/components/ask-duncit/AskSuggestionCards';
import {
  AskAlertsBar,
  AskEmptyState,
  AskSuggestionBubbles,
} from '@/components/ask-duncit/AskSuggestions';
import { AskUnready } from '@/components/ask-duncit/AskUnready';
import { KeyboardScreen } from '@/components/KeyboardScreen';
import { SIDE_PAD, STATE_PAD } from '@/components/ui-standard';
import { useAskDuncit } from '@/hooks/useAskDuncit';
import { useAskDuncitVoice } from '@/hooks/useAskDuncitVoice';
import { useAiSwitchedOff } from '@/hooks/useAiSwitchedOff';
import { useMe } from '@/hooks/useMe';
import { useTranslation } from '@/hooks/useTranslation';
import type { RootStackParamList } from '@/navigation/types';
import { fireAndForget } from '@/utils/fire-and-forget';

type Route = RouteProp<RootStackParamList, 'AskDuncit'>;
type Nav = NativeStackNavigationProp<RootStackParamList, 'AskDuncit'>;

/**
 * Ask Duncit on native — the Tamagui twin of mWeb's AskDuncitPage: same
 * server, same shared thread reducers, same features and copy keys.
 */
export function AskDuncitScreen() {
  const { t } = useTranslation();
  const route = useRoute<Route>();
  const navigation = useNavigation<Nav>();
  const conversationId = route.params?.conversationId ?? null;
  const from = route.params?.from ?? null;
  const [historyOpen, setHistoryOpen] = useState(false);
  const [handoverOpen, setHandoverOpen] = useState(false);
  const openConversation = useCallback(
    (id: string | null) =>
      navigation.setParams({ conversationId: id ?? undefined, from: from ?? undefined }),
    [navigation, from],
  );
  const ai = useAskDuncit({ conversationId, from, onConversationCreated: openConversation });
  const voice = useAskDuncitVoice(ai.bootstrap?.role_key ?? 'MEMBER');
  const voiceOff = useAiSwitchedOff();
  const me = useMe().data?.me;
  const { bootstrap, thread } = ai;
  const errorText = ai.errorText ?? voice.speakError;
  const clearError = () => {
    ai.clearError();
    voice.clearSpeakError();
  };

  // Never rejects: false says the message was not taken, so the composer keeps it.
  const send = useCallback(
    (text: string, attachments: AskDuncitAttachmentView[] = []) => ai.send(text, attachments),
    [ai],
  );
  const speak = useCallback(
    (id: string, text: string) => fireAndForget(voice.speak(id, text)),
    [voice],
  );

  if (!bootstrap) {
    return (
      <AskUnready
        failed={Boolean(ai.bootstrapError)}
        onRetry={() => fireAndForget(ai.retryBootstrap())}
      />
    );
  }

  const streaming = Boolean(thread.streamingId);
  const started = thread.messages.length > 0;
  const { features } = bootstrap;
  return (
    // A pushed screen with no tab bar: reserve the status bar AND the navigation
    // bar (Android draws edge-to-edge since Expo SDK 54), then lift the composer
    // above the keyboard with the shared KeyboardScreen — RN's
    // KeyboardAvoidingView does nothing on Android here and left the input
    // behind the keyboard.
    <SafeAreaView edges={['top', 'bottom']} style={{ flex: 1 }}>
      <KeyboardScreen>
        <YStack flex={1} backgroundColor="$background" testID="ask-duncit-screen">
          <AskGround />
          <AskHeader
            roleKey={bootstrap.role_key}
            showHistory={features.chat_history}
            canHandOver={features.handover && Boolean(thread.conversationId)}
            onHistory={() => setHistoryOpen(true)}
            onNew={() => openConversation(null)}
            onHandOver={() => setHandoverOpen(true)}
          />
          {bootstrap.available ? (
            <>
              <AskAlertsBar alerts={bootstrap.alerts} onAsk={send} />
              {ai.loadError && (
                <Text color="$danger" {...SIDE_PAD} paddingTop={12} role="alert">
                  {t('askDuncit.errors.INTERNAL')}
                </Text>
              )}
              <AskMessageList
                messages={thread.messages}
                hasMore={thread.hasMore}
                loadingOlder={ai.loading}
                canRollback={features.rollback}
                voice={features.voice}
                speakingId={voice.speakingId}
                empty={
                  <AskEmptyState
                    name={me?.first_name}
                    orb={askOrbVoiceState(voice.dictation.phase)}
                  >
                    <AskSuggestionCards
                      suggestions={bootstrap.suggestions}
                      disabled={ai.sending}
                      onPick={send}
                    />
                  </AskEmptyState>
                }
                onLoadOlder={() => fireAndForget(ai.loadOlder())}
                onDecide={(id, approve) => fireAndForget(ai.decide(id, approve))}
                onRollback={(id) => fireAndForget(ai.rollback(id))}
                onRate={(id, rating) => fireAndForget(ai.rate(id, rating))}
                onSpeak={speak}
              />
              {errorText ? (
                <Text
                  color="$danger"
                  fontSize={13}
                  {...SIDE_PAD}
                  paddingBottom={8}
                  role="alert"
                  onPress={clearError}
                >
                  {t(errorText)}
                </Text>
              ) : null}
              {started && !streaming && (
                <AskSuggestionBubbles
                  layout="scroll"
                  suggestions={bootstrap.suggestions}
                  disabled={ai.sending}
                  onPick={send}
                />
              )}
              <AskComposer
                streaming={streaming}
                sending={ai.sending}
                maxChars={bootstrap.limits.max_input_chars}
                maxAttachments={features.uploads ? bootstrap.limits.max_attachments : 0}
                voiceEnabled={features.voice}
                voiceOff={voiceOff}
                dictation={voice.dictation}
                onSend={send}
                onStop={ai.stop}
              />
            </>
          ) : (
            <Text testID="ask-duncit-unavailable" {...STATE_PAD} color="$muted" textAlign="center">
              {t(unavailableKey(bootstrap.unavailable_reason))}
            </Text>
          )}
          <AskHistorySheet
            open={historyOpen}
            activeId={thread.conversationId}
            showMemory={features.memory}
            onClose={() => setHistoryOpen(false)}
            onOpenConversation={(id) => {
              setHistoryOpen(false);
              openConversation(id);
            }}
            onDeletedActive={() => openConversation(null)}
          />
          <AskHandoverSheet
            open={handoverOpen}
            busy={ai.handingOver}
            onClose={() => setHandoverOpen(false)}
            onSubmit={ai.handover}
          />
        </YStack>
      </KeyboardScreen>
    </SafeAreaView>
  );
}
