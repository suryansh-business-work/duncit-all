import type { ComponentProps } from 'react';
import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';
import { PRESS_STYLE } from '@duncit/buttons-native';
import { askDuncitSuggestionCard, suggestionText, type AskDuncitCardIcon } from '@duncit/utils';

import type { AskDuncitBootstrap } from '@/hooks/useAskDuncit';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';

type Bootstrap = NonNullable<AskDuncitBootstrap>;

const CARD_ICONS: Record<AskDuncitCardIcon, ComponentProps<typeof MaterialIcons>['name']> = {
  approvals: 'fact-check',
  attention: 'assignment-late',
  chat: 'chat-bubble-outline',
  club: 'groups',
  health: 'favorite-border',
  help: 'auto-awesome',
  host: 'campaign',
  jobs: 'work-outline',
  members: 'people-alt',
  near: 'near-me',
  orders: 'local-shipping',
  platform: 'insights',
  pod: 'local-activity',
  products: 'inventory-2',
  profile: 'person-outline',
  region: 'public',
  stats: 'bar-chart',
  upcoming: 'event-available',
  venue: 'storefront',
};

interface Props {
  suggestions: Bootstrap['suggestions'];
  disabled: boolean;
  onPick: (text: string) => void;
}

/** The questions to start from, one card each — the twin of mWeb's SuggestionCards. */
export function AskSuggestionCards({ suggestions, disabled, onPick }: Readonly<Props>) {
  const { t } = useTranslation();
  const { muted, primary } = useThemeColors();
  if (!suggestions.length) return null;
  return (
    <YStack gap={8} alignSelf="stretch" role="list" aria-label={t('askDuncit.suggestionsLabel')}>
      {suggestions.map((s) => {
        const text = suggestionText(s, t);
        const { icon, hintKey } = askDuncitSuggestionCard(s);
        return (
          <XStack
            key={s.id}
            testID={`ask-duncit-suggestion-${s.id}`}
            role="button"
            tabIndex={0}
            aria-label={hintKey ? `${text}. ${t(hintKey)}` : text}
            aria-disabled={disabled}
            onPress={disabled ? undefined : () => onPick(text)}
            pressStyle={PRESS_STYLE.control}
            opacity={disabled ? 0.5 : 1}
            alignItems="center"
            gap={12}
            minHeight={68}
            padding={12}
            paddingRight={16}
            borderRadius={20}
            backgroundColor="$surface"
          >
            <YStack
              width={44}
              height={44}
              borderRadius={22}
              alignItems="center"
              justifyContent="center"
              backgroundColor="$soft"
            >
              <MaterialIcons name={CARD_ICONS[icon]} size={22} color={primary} />
            </YStack>
            <YStack flex={1} minWidth={0}>
              <Text fontSize={14} fontWeight="700" color="$color">
                {text}
              </Text>
              {hintKey ? (
                <Text fontSize={12} lineHeight={16} color="$muted">
                  {t(hintKey)}
                </Text>
              ) : null}
            </YStack>
            <MaterialIcons name="arrow-forward" size={20} color={muted} />
          </XStack>
        );
      })}
    </YStack>
  );
}
