import { ActivityIndicator } from 'react-native';
import { Text, XStack, YStack } from 'tamagui';
import {
  marketingConsentNote,
  marketingConsentSentence,
  needsMarketingAnswer,
  type MarketingChannel,
} from '@duncit/utils';

import { AppSwitch } from '@/components/AppSwitch';
import { DuncitButton } from '@/components/DuncitButton';
import { useDateFormat } from '@/hooks/useDateFormat';
import type { MarketingConsent } from '@/hooks/useMarketingConsents';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import { fireAndForget } from '@/utils/fire-and-forget';

interface Props {
  row: MarketingConsent;
  /** Another channel is being saved, or this one is. */
  locked: boolean;
  busy: boolean;
  onAnswer: (channel: MarketingChannel, agreed: boolean) => Promise<void>;
}

/** One channel: the exact sentence a yes agrees to, its switch, and what we hold on record. RN twin of mWeb's. */
export function MarketingConsentRow({ row, locked, busy, onAnswer }: Readonly<Props>) {
  const { t } = useTranslation();
  const { formatDate } = useDateFormat();
  const { primary } = useThemeColors();
  const sentence = marketingConsentSentence(t, row.channel);
  const note = marketingConsentNote(t, row, formatDate);
  const answer = (agreed: boolean) => fireAndForget(onAnswer(row.channel, agreed));

  return (
    <YStack testID={`marketing-consent-${row.channel}`} gap="$1" paddingVertical="$3">
      <XStack alignItems="center" gap="$3">
        <Text flex={1} fontSize={15} color="$color">
          {sentence}
        </Text>
        {busy ? (
          <ActivityIndicator
            testID={`marketing-consent-busy-${row.channel}`}
            color={primary}
            aria-label={t('mweb.a11y.loading')}
          />
        ) : (
          <AppSwitch
            testID={`marketing-consent-switch-${row.channel}`}
            aria-label={sentence}
            value={row.enabled}
            disabled={locked || !row.reachable}
            onValueChange={answer}
          />
        )}
      </XStack>
      {note ? (
        <Text fontSize={14} color="$muted">
          {note}
        </Text>
      ) : null}
      {needsMarketingAnswer(row) ? (
        <DuncitButton
          testID={`marketing-consent-agree-${row.channel}`}
          label={t('privacy.marketing.agree')}
          size="sm"
          disabled={locked}
          onPress={() => answer(true)}
        />
      ) : null}
    </YStack>
  );
}
