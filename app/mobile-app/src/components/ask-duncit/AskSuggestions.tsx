import type { ReactNode } from 'react';
import { ScrollView } from 'react-native';
import { Text, XStack, YStack } from 'tamagui';
import { spacing } from '@duncit/auth-tokens';
import { PRESS_STYLE } from '@duncit/buttons-native';
import { alertText, suggestionText, type AskOrbState } from '@duncit/utils';

import { PageRise } from '@/animations/PageRise';
import { DuncitButton } from '@/components/DuncitButton';
import { useTranslation } from '@/hooks/useTranslation';
import type { AskDuncitBootstrap } from '@/hooks/useAskDuncit';
import { AskOrb } from './AskOrb';
import { hitSlopFor } from '@/utils/hit-slop';

type Bootstrap = NonNullable<AskDuncitBootstrap>;

interface BubblesProps {
  suggestions: Bootstrap['suggestions'];
  disabled: boolean;
  /** `wrap` fills the opening screen; `scroll` is one line above the box. */
  layout: 'wrap' | 'scroll';
  onPick: (text: string) => void;
}

/** Suggestion bubbles — the twin of mWeb's SuggestionBubbles. */
export function AskSuggestionBubbles({
  suggestions,
  disabled,
  layout,
  onPick,
}: Readonly<BubblesProps>) {
  const { t } = useTranslation();
  if (!suggestions.length) return null;
  const bubbles = suggestions.map((s) => {
    const text = suggestionText(s, t);
    return (
      <XStack
        hitSlop={hitSlopFor(40)}
        key={s.id}
        testID={`ask-duncit-suggestion-${s.id}`}
        role="button"
        tabIndex={0}
        aria-label={text}
        aria-disabled={disabled}
        onPress={disabled ? undefined : () => onPick(text)}
        pressStyle={PRESS_STYLE.control}
        opacity={disabled ? 0.45 : 1}
        borderRadius={22}
        backgroundColor="$surface"
        paddingHorizontal={16}
        paddingVertical={8}
        minHeight={40}
        maxWidth="100%"
        alignItems="center"
      >
        <Text fontSize={13} fontWeight="600" color="$color">
          {text}
        </Text>
      </XStack>
    );
  });
  if (layout === 'wrap') {
    return (
      <XStack
        flexWrap="wrap"
        justifyContent="center"
        gap={8}
        role="list"
        aria-label={t('askDuncit.suggestionsLabel')}
      >
        {bubbles}
      </XStack>
    );
  }
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      accessibilityLabel={t('askDuncit.suggestionsLabel')}
      style={{ flexGrow: 0 }}
      contentContainerStyle={{ gap: 8, paddingHorizontal: spacing.screen }}
    >
      {bubbles}
    </ScrollView>
  );
}

const TONE = { CRITICAL: '$danger', WARN: '$warning', INFO: '$info' } as const;

/** Proactive alerts — the twin of mWeb's AlertsBar. */
export function AskAlertsBar({
  alerts,
  onAsk,
}: Readonly<{ alerts: Bootstrap['alerts']; onAsk: (text: string) => void }>) {
  const { t } = useTranslation();
  if (!alerts.length) return null;
  return (
    <YStack gap={8} paddingHorizontal={spacing.screen} paddingTop={12}>
      {alerts.map((alert) => (
        <XStack
          key={alert.id}
          alignItems="center"
          gap={8}
          borderWidth={1}
          borderColor={TONE[alert.severity as keyof typeof TONE] ?? '$info'}
          borderRadius={12}
          padding={12}
          role="alert"
        >
          <Text flex={1} fontSize={13} lineHeight={18} color="$color">
            {alertText(alert, t)}
          </Text>
          <DuncitButton
            size="sm"
            variant="soft"
            tone="neutral"
            label={t('askDuncit.alerts.ask')}
            onPress={() => onAsk(t(alert.prompt_key))}
          />
        </XStack>
      ))}
    </YStack>
  );
}

/** The empty conversation: who it is, a greeting by name, and the questions to start from — the twin of mWeb's EmptyState. */
export function AskEmptyState({
  name,
  orb,
  children,
}: Readonly<{ name?: string | null; orb?: AskOrbState; children?: ReactNode }>) {
  const { t } = useTranslation();
  return (
    <PageRise>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ flexGrow: 1, justifyContent: 'center' }}
      >
        <YStack
          alignItems="center"
          gap={16}
          paddingVertical={16}
          paddingHorizontal={spacing.screen}
        >
          <AskOrb state={orb} />
          <YStack alignItems="center" gap={8} paddingHorizontal={8}>
            <YStack alignItems="center">
              <Text fontSize={24} fontWeight="700" color="$color" textAlign="center">
                {name
                  ? t('askDuncit.empty.greeting', { vars: { name } })
                  : t('askDuncit.empty.greetingAnon')}
              </Text>
              <Text fontSize={24} fontWeight="700" color="$primary" textAlign="center">
                {t('askDuncit.empty.ask')}
              </Text>
            </YStack>
            <Text fontSize={14} lineHeight={20} color="$muted" textAlign="center">
              {t('askDuncit.empty.lead')}
            </Text>
          </YStack>
          {children}
          <Text
            testID="ask-duncit-beta-hint"
            fontSize={12}
            lineHeight={18}
            color="$muted"
            textAlign="center"
          >
            {t('askDuncit.betaHint')}
          </Text>
        </YStack>
      </ScrollView>
    </PageRise>
  );
}
