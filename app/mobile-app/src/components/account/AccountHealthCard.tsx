import { Text, XStack, YStack } from 'tamagui';

import type { AccountHealth } from '@/hooks/useAccount';
import { useTranslation } from '@/hooks/useTranslation';
import { SettingsRow } from './SettingsRow';

const BANDS = {
  GREEN: { key: 'mweb.account.healthGood', color: '$success' },
  YELLOW: { key: 'mweb.account.healthFair', color: '$warning' },
  RED: { key: 'mweb.account.healthAttention', color: '$danger' },
} as const;

/** Account health as one row with its band; the score and its make-up are on the
 * screen it opens. RN twin of mWeb's AccountHealthSummary. */
export function AccountHealthCard({
  health,
  onPress,
}: Readonly<{ health: AccountHealth; onPress?: () => void }>) {
  const { t } = useTranslation();
  const band = BANDS[health.band as keyof typeof BANDS];

  return (
    <SettingsRow
      testID="account-health"
      icon="health-and-safety"
      title={t('mweb.common.accountHealth')}
      onPress={onPress}
      right={
        band ? (
          <XStack
            paddingHorizontal={12}
            paddingVertical={4}
            borderRadius={999}
            overflow="hidden"
          >
            {/* The band's own colour, faint behind its word. */}
            <YStack position="absolute" inset={0} backgroundColor={band.color} opacity={0.12} />
            <Text testID="account-health-band" fontSize={12} fontWeight="700" color={band.color}>
              {t(band.key)}
            </Text>
          </XStack>
        ) : null
      }
    />
  );
}
