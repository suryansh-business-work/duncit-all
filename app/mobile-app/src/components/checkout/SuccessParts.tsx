import { MaterialIcons } from '@expo/vector-icons';
import { Spinner, Text, XStack } from 'tamagui';

import { RollingNumber } from '@/animations/RollingNumber';
import { PinnedActions } from '@/components/PinnedActions';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import { PRESS_STYLE } from '@duncit/buttons-native';
import { spacing } from '@duncit/auth-tokens';

interface ActionButtonProps {
  testID: string;
  ariaLabel: string;
  busy: boolean;
  onPress: () => void;
  label: string;
  iconName: keyof typeof MaterialIcons.glyphMap;
  variant: 'filled' | 'outlined';
}

/** Stretched pill button with a busy spinner — used for ticket/invoice downloads. */
export function ActionButton({
  testID,
  ariaLabel,
  busy,
  onPress,
  label,
  iconName,
  variant,
}: Readonly<ActionButtonProps>) {
  const { onPrimary, primary } = useThemeColors();
  const { t } = useTranslation();
  const filled = variant === 'filled';
  return (
    <XStack
      testID={testID}
      role="button"
      tabIndex={0}
      aria-label={ariaLabel}
      aria-disabled={busy}
      onPress={busy ? undefined : onPress}
      alignItems="center"
      justifyContent="center"
      gap={8}
      alignSelf="stretch"
      minHeight={52}
      paddingVertical={spacing.xs}
      borderRadius={999}
      borderWidth={filled ? 0 : 1}
      borderColor="$primary"
      backgroundColor={filled ? '$primary' : undefined}
      opacity={busy ? 0.6 : 1}
      pressStyle={PRESS_STYLE.control}
    >
      {busy ? (
        <Spinner size="small" color={filled ? onPrimary : '$primary'} />
      ) : (
        <MaterialIcons name={iconName} size={18} color={filled ? onPrimary : primary} />
      )}
      <Text
        flexShrink={1}
        textAlign="center"
        fontSize={15}
        fontWeight="600"
        color={filled ? onPrimary : '$accent'}
      >
        {busy ? t('mweb.checkout.preparing') : label}
      </Text>
    </XStack>
  );
}

/** One label · value line of the receipt card; `bold` is the amount paid. */
export function Row({
  label,
  value,
  bold,
}: Readonly<{ label: string; value: string; bold?: boolean }>) {
  return (
    <XStack justifyContent="space-between" alignItems="center" gap={12}>
      <Text
        flexShrink={1}
        fontSize={13}
        fontWeight={bold ? '700' : '500'}
        color={bold ? '$color' : '$muted'}
      >
        {label}
      </Text>
      {/* An amount stays on one line and its digits roll; an id or a date may wrap in its
          own column. */}
      {bold ? (
        <RollingNumber
          value={value}
          fontSize={16}
          lineHeight={22}
          fontWeight="700"
          color="$color"
        />
      ) : (
        <Text flexShrink={1} textAlign="right" fontSize={13} fontWeight="600" color="$color">
          {value}
        </Text>
      )}
    </XStack>
  );
}

/** Where to go after a booking, pinned under the confirmation: Home, and the
 * booking (or order) just made. */
export function SuccessNav({
  onHome,
  onProfile,
  profileLabel,
}: Readonly<{ onHome: () => void; onProfile: () => void; profileLabel: string }>) {
  const { t } = useTranslation();
  return (
    <PinnedActions testID="success-nav">
      <XStack gap={10} alignSelf="stretch">
        <XStack
          testID="success-home"
          role="button"
          tabIndex={0}
          aria-label={t('mweb.checkout.goHome')}
          onPress={onHome}
          flex={1}
          height={48}
          alignItems="center"
          justifyContent="center"
          borderRadius={999}
          borderWidth={1}
          borderColor="$borderColor"
          pressStyle={PRESS_STYLE.control}
        >
          <Text fontSize={14} fontWeight="600" color="$color">
            {t('mweb.checkout.home')}
          </Text>
        </XStack>
        <XStack
          testID="success-profile"
          role="button"
          tabIndex={0}
          aria-label={t('mweb.checkout.viewBookings')}
          onPress={onProfile}
          flex={1}
          height={48}
          alignItems="center"
          justifyContent="center"
          borderRadius={999}
          backgroundColor="$primary"
          pressStyle={PRESS_STYLE.control}
        >
          <Text fontSize={14} fontWeight="600" color="$onPrimary">
            {profileLabel}
          </Text>
        </XStack>
      </XStack>
    </PinnedActions>
  );
}
