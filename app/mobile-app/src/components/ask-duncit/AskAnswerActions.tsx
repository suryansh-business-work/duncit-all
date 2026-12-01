import { useEffect, useState } from 'react';
import * as Clipboard from 'expo-clipboard';
import { Text, XStack } from 'tamagui';
import { markdownToPlainText, type AskDuncitMessageView } from '@duncit/utils';

import { useTranslation } from '@/hooks/useTranslation';
import { AskIconButton } from './AskIconButton';

interface Props {
  message: AskDuncitMessageView;
  voice: boolean;
  speaking: boolean;
  onRate: (messageId: string, rating: 'UP' | 'DOWN') => void;
  onSpeak: (messageId: string, text: string) => void;
}

/** How long "copied" stays on the button. */
const COPIED_MS = 2000;

/** Under a finished answer: copy it, rate it, hear it — the twin of mWeb's AnswerActions. */
export function AskAnswerActions({ message, voice, speaking, onRate, onSpeak }: Readonly<Props>) {
  const { t } = useTranslation();
  const [copy, setCopy] = useState<'idle' | 'copied' | 'failed'>('idle');

  useEffect(() => {
    if (copy === 'idle') return undefined;
    const timer = setTimeout(() => setCopy('idle'), COPIED_MS);
    return () => clearTimeout(timer);
  }, [copy]);

  const copyAnswer = () => {
    Clipboard.setStringAsync(markdownToPlainText(message.content))
      .then(() => setCopy('copied'))
      .catch(() => setCopy('failed'));
  };

  return (
    <XStack alignItems="center" flexWrap="wrap" gap={4}>
      <AskIconButton
        testID="ask-duncit-copy"
        icon={copy === 'copied' ? 'check' : 'content-copy'}
        size={18}
        label={t(copy === 'copied' ? 'askDuncit.copied' : 'askDuncit.copy')}
        onPress={copyAnswer}
      />
      <AskIconButton
        icon="thumb-up-off-alt"
        size={18}
        label={t('askDuncit.feedback.up')}
        active={message.feedback_rating === 'UP'}
        onPress={() => onRate(message.id, 'UP')}
      />
      <AskIconButton
        icon="thumb-down-off-alt"
        size={18}
        label={t('askDuncit.feedback.down')}
        active={message.feedback_rating === 'DOWN'}
        onPress={() => onRate(message.id, 'DOWN')}
      />
      {voice && (
        <AskIconButton
          icon={speaking ? 'stop-circle' : 'volume-up'}
          size={18}
          label={t(speaking ? 'askDuncit.voice.stopReading' : 'askDuncit.voice.readAloud')}
          onPress={() => onSpeak(message.id, message.content)}
        />
      )}
      {copy === 'failed' && (
        <Text fontSize={12} color="$danger" role="alert">
          {t('askDuncit.copyFailed')}
        </Text>
      )}
      {message.low_confidence && (
        <Text fontSize={12} color="$muted">
          {t('askDuncit.lowConfidence')}
        </Text>
      )}
    </XStack>
  );
}
