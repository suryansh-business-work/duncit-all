import { memo } from 'react';
import { MaterialIcons } from '@expo/vector-icons';
import { Animated } from 'react-native';
import { Text, XStack, YStack } from 'tamagui';
import {
  askOrbAnswerState,
  errorKey,
  runningToolTitle,
  type AskDuncitMessageView,
} from '@duncit/utils';

import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import { AskActionCard } from './AskActionCard';
import { AskAnswerActions } from './AskAnswerActions';
import { AskAssistantBody } from './AskAssistantBody';
import { AskAvatar } from './AskAvatar';
import { AskToolSteps } from './AskToolSteps';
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

function Attachments({ message }: Readonly<{ message: AskDuncitMessageView }>) {
  const { muted, onPrimary } = useThemeColors();
  const mine = message.role === 'user';
  return (
    <>
      {message.attachments.map((file) => (
        <XStack key={file.url} alignItems="center" gap={4} marginTop={4}>
          <MaterialIcons name="attach-file" size={14} color={mine ? onPrimary : muted} />
          <Text fontSize={12} color={mine ? '$onPrimary' : '$muted'} numberOfLines={1}>
            {file.name}
          </Text>
        </XStack>
      ))}
    </>
  );
}

/** The person's own words: a bubble in the brand colour, to the right. */
function OwnBubble({ message }: Readonly<{ message: AskDuncitMessageView }>) {
  return (
    <YStack
      maxWidth="85%"
      paddingHorizontal={16}
      paddingVertical={10}
      borderRadius={18}
      borderBottomRightRadius={6}
      backgroundColor="$primary"
    >
      <Text fontSize={14} lineHeight={20} color="$onPrimary">
        {message.content}
      </Text>
      <Attachments message={message} />
    </YStack>
  );
}

type AnswerProps = Pick<Props, 'message' | 'voice' | 'speaking' | 'onRate' | 'onSpeak'>;

/** The assistant's answer: its picture, then one card holding the steps, the words and what can be done with them. */
function AnswerCard({ message, voice, speaking, onRate, onSpeak }: Readonly<AnswerProps>) {
  const { t } = useTranslation();
  const done = message.status === 'COMPLETE' || message.status === 'STOPPED';
  const failed = message.status === 'FAILED' || Boolean(message.error_code);
  const orb = askOrbAnswerState({
    streaming: message.status === 'STREAMING',
    hasText: Boolean(message.content),
    runningStep: Boolean(runningToolTitle(message.tool_calls)),
    speaking,
  });
  return (
    <XStack alignSelf="stretch" alignItems="flex-start" gap={8}>
      <AskAvatar state={orb} />
      <YStack
        testID="ask-duncit-answer"
        flex={1}
        minWidth={0}
        padding={14}
        borderRadius={20}
        borderTopLeftRadius={6}
        backgroundColor="$surface"
      >
        <AskToolSteps calls={message.tool_calls} />
        <AskAssistantBody message={message} />
        <Attachments message={message} />
        {failed && (
          <Text fontSize={14} color="$danger" role="alert" marginTop={message.content ? 6 : 0}>
            {t(errorKey(message.error_code))}
          </Text>
        )}
        {message.status === 'STOPPED' && (
          <Text fontSize={12} color="$muted" marginTop={4}>
            {t('askDuncit.stopped')}
          </Text>
        )}
        {message.knowledge_refs?.length ? (
          <Text fontSize={12} color="$muted" marginTop={8}>
            {`${t('askDuncit.sources')}: ${message.knowledge_refs.map((ref) => ref.title).join(' · ')}`}
          </Text>
        ) : null}
        {done && message.content ? (
          <YStack marginTop={4}>
            <AskAnswerActions
              message={message}
              voice={voice}
              speaking={speaking}
              onRate={onRate}
              onSpeak={onSpeak}
            />
          </YStack>
        ) : null}
      </YStack>
    </XStack>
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
  const mine = message.role === 'user';
  const rise = useRiseIn();
  return (
    <Animated.View style={rise}>
      <YStack
        alignItems={mine ? 'flex-end' : 'flex-start'}
        gap={8}
        testID={`ask-duncit-message-${message.role}`}
      >
        {mine ? (
          <OwnBubble message={message} />
        ) : (
          <AnswerCard
            message={message}
            voice={voice}
            speaking={speaking}
            onRate={onRate}
            onSpeak={onSpeak}
          />
        )}
        {message.actions.map((action) => (
          // Lined up with the answer card, past the assistant's picture.
          <YStack key={action.id} alignSelf="stretch" paddingLeft={40}>
            <AskActionCard
              action={action}
              canRollback={canRollback}
              onDecide={onDecide}
              onRollback={onRollback}
            />
          </YStack>
        ))}
      </YStack>
    </Animated.View>
  );
}

export const AskMessageBubble = memo(AskMessageBubbleInner);
