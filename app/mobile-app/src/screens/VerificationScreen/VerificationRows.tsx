import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';
import { radii, spacing } from '@duncit/auth-tokens';
import { PRESS_STYLE } from '@duncit/buttons-native';
import {
  bankSummary,
  isVerificationSettled,
  STATUS_META,
  VERIFICATION_LABEL_KEYS,
  type VerificationType,
} from '@duncit/verification';

import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import type { Verification } from '@/hooks/useVerifications';

type IconName = keyof typeof MaterialIcons.glyphMap;

const TYPE_ICON: Record<VerificationType, IconName> = {
  IDENTITY: 'badge',
  ADDRESS: 'home',
  EMAIL: 'email',
  PHONE: 'call',
  WHATSAPP: 'chat',
  AADHAAR: 'fingerprint',
  PAN: 'credit-card',
  BANK_ACCOUNT: 'account-balance',
};

/** The mark at a row's end: where the check stands, or the way in. */
function StateMark({ status }: Readonly<{ status: Verification['status'] }>) {
  const { muted, success, warning, danger } = useThemeColors();
  if (isVerificationSettled(status)) {
    return <MaterialIcons name="check-circle" size={22} color={success} />;
  }
  if (status === 'PENDING') return <MaterialIcons name="schedule" size={22} color={warning} />;
  if (status === 'REJECTED') return <MaterialIcons name="error" size={22} color={danger} />;
  return <MaterialIcons name="chevron-right" size={22} color={muted} />;
}

interface Props {
  items: readonly Verification[];
  onSelect: (type: VerificationType) => void;
}

/** Every check as one summary row, each opening its own page. mWeb twin:
 * VerificationRows in @duncit/verification/mui. */
export function VerificationRows({ items, onSelect }: Readonly<Props>) {
  const { t } = useTranslation();
  const { primary } = useThemeColors();

  return (
    <YStack
      testID="verification-rows"
      backgroundColor="$surface"
      borderRadius={radii.lg}
      paddingHorizontal={spacing.md}
    >
      {items.map((item, index) => {
        const title = t(VERIFICATION_LABEL_KEYS[item.type]);
        const held = item.type === 'BANK_ACCOUNT' ? bankSummary(item) : null;
        const summary = [t(STATUS_META[item.status].labelKey), held].filter(Boolean).join(' · ');
        return (
          <XStack
            key={item.type}
            testID={`verification-row-${item.type}`}
            role="button"
            tabIndex={0}
            aria-label={`${title}, ${summary}`}
            onPress={() => onSelect(item.type)}
            pressStyle={PRESS_STYLE.control}
            alignItems="center"
            gap={spacing.sm}
            paddingVertical={spacing.md}
            borderTopWidth={index > 0 ? 1 : 0}
            borderColor="$borderColor"
          >
            <MaterialIcons name={TYPE_ICON[item.type]} size={22} color={primary} />
            <YStack flex={1}>
              <Text fontSize={15} fontWeight="700" color="$color">
                {title}
              </Text>
              <Text fontSize={12} color="$muted">
                {summary}
              </Text>
            </YStack>
            <StateMark status={item.status} />
          </XStack>
        );
      })}
    </YStack>
  );
}
