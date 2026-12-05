import { memo } from 'react';
import { MaterialIcons } from '@expo/vector-icons';
import { Animated } from 'react-native';
import { Text, XStack, YStack } from 'tamagui';
import {
  errorKey,
  repeatKeys,
  runningToolTitle,
  toolStatusKey,
  visibleToolCalls,
  type AskDuncitMessageView,
} from '@duncit/utils';

import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import { AskActionCard } from './AskActionCard';
import { AskAnswerActions } from './AskAnswerActions';
import { AskMarkdown } from './AskMarkdown';
import { AskTypingDots } from './AskTypingDots';
import { useRiseIn } from './askMotion';

interface Props {
  message: AskDuncitMessageView;
  canRollback: boolean;
  voice: boolean;
  speaking: boolean;
  onDecide: (actionId: string, approve: boolean) => void;
  onRollback: (actionId: string) => void;
  onRate: (messageId: string, rating: 'UP' | 'DOWN') => void;
  onSpeak: (messageId: string, text: string) => void;
}

/** What the assistant did for this answer, as quiet labels. Its own plumbing is never shown. */
function ToolSteps({ calls }: Readonly<{ calls: AskDuncitMessageView['tool_calls'] }>) {
  const { t } = useTranslation();
  const shown = visibleToolCalls(calls).filter((call) => call.status !== 'RUNNING');
  if (!shown.length) return null;
  const keys = repeatKeys(shown.map((call) => call.name));
  return (
    <XStack flexWrap="wrap" gap={6} marginBottom={8}>
      {shown.map((call, i) => (
        <XStack
          key={keys[i]}
          alignItems="center"
          borderWidth={1}
          borderColor="$borderColor"
          borderRadius={999}
          paddingHorizontal={10}
          paddingVertical={4}
          maxWidth="100%"
        >
          <Text fontSize={12} color="$muted" numberOfLines={1}>
            {`${call.title} · ${t(toolStatusKey(call.status))}`}
          </Text>
        </XStack>
      ))}
    </XStack>
  );
}

/** The answer so far, and what the assistant is doing while more is coming. */
function AssistantBody({ message }: Readonly<{ message: AskDuncitMessageView }>) {
  const { t } = useTranslation();
  const streaming = message.status === 'STREAMING';
  const running = streaming ? runningToolTitle(message.tool_calls) : null;
  return (
    <>
      {message.content ? <AskMarkdown text={message.content} /> : null}
      {streaming && (!message.content || running) ? (
        <XStack gap={8} alignItems="center" marginTop={message.content ? 8 : 0} aria-live="polite">
          <AskTypingDots />
          <Text fontSize={14} color="$muted" flexShrink={1}>
            {running ? `${running}…` : t('askDuncit.thinking')}
          </Text>
        </XStack>
      ) : null}
    </>
  );
}

/** One message — the twin of mWeb's MessageBubble. */
function AskMessageBubbleInner({
  message,
  canRollback,
  voice,
  speaking,
  onDecide,
  onRollback,
  onRate,
  onSpeak,
}: Readonly<Props>) {
  const { t } = useTranslation();
  const { muted, onPrimary } = useThemeColors();
  const mine = message.role === 'user';
  const done = message.status === 'COMPLETE' || message.status === 'STOPPED';
  const failed = message.status === 'FAILED' || Boolean(message.error_code);
  const rise = useRiseIn();
  return (
    <Animated.View style={rise}>
      <YStack
        alignItems={mine ? 'flex-end' : 'flex-start'}
        gap={8}
        testID={`ask-duncit-message-${message.role}`}
      >
        <YStack
          // The answer gets the width of the screen; the person's own words stay a bubble.
          maxWidth={mine ? '85%' : '100%'}
          paddingHorizontal={16}
          paddingVertical={10}
          borderRadius={18}
          borderBottomRightRadius={mine ? 6 : 18}
          borderBottomLeftRadius={mine ? 18 : 6}
          backgroundColor={mine ? '$primary' : '$surface'}
          borderWidth={mine ? 0 : 1}
          borderColor="$borderColor"
        >
          {mine ? (
            <Text fontSize={14} lineHeight={20} color="$onPrimary">
              {message.content}
            </Text>
          ) : (
            <>
              <ToolSteps calls={message.tool_calls} />
              <AssistantBody message={message} />
            </>
          )}
          {message.attachments.map((file) => (
            <XStack key={file.url} alignItems="center" gap={4} marginTop={4}>
              <MaterialIcons name="attach-file" size={14} color={mine ? onPrimary : muted} />
              <Text fontSize={12} color={mine ? '$onPrimary' : '$muted'} numberOfLines={1}>
                {file.name}
              </Text>
            </XStack>
          ))}
          {failed && !mine && (
            <Text fontSize={14} color="$danger" role="alert" marginTop={message.content ? 6 : 0}>
              {t(errorKey(message.error_code))}
            </Text>
          )}
          {message.status === 'STOPPED' && (
            <Text fontSize={12} color="$muted" marginTop={4}>
              {t('askDuncit.stopped')}
            </Text>
          )}
        </YStack>
        {message.actions.map((action) => (
          <YStack key={action.id} width="100%">
            <AskActionCard
              action={action}
              canRollback={canRollback}
              onDecide={onDecide}
              onRollback={onRollback}
            />
          </YStack>
        ))}
        {!mine && done && message.content ? (
          <AskAnswerActions
            message={message}
            voice={voice}
            speaking={speaking}
            onRate={onRate}
            onSpeak={onSpeak}
          />
        ) : null}
        {!mine && message.knowledge_refs?.length ? (
          <Text fontSize={12} color="$muted">
            {`${t('askDuncit.sources')}: ${message.knowledge_refs.map((ref) => ref.title).join(' · ')}`}
          </Text>
        ) : null}
      </YStack>
    </Animated.View>
  );
}

export const AskMessageBubble = memo(AskMessageBubbleInner);
