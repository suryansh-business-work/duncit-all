import { useEffect } from 'react';
import { AccessibilityInfo } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack } from 'tamagui';
import { radii, spacing } from '@duncit/auth-tokens';
import { PRESS_STYLE } from '@duncit/buttons-native';

import { useThemeColors } from '@/hooks/useThemeColors';
import { useVenueToastStore } from '@/stores/venue-toast.store';

/** How long a notice stays before it leaves on its own. */
export const TOAST_NOTICE_MS = 5000;

/** "Request sent", "Accepted" — what an answer given from a card came to. A tap dismisses it. */
export function ToastNotice() {
  const notice = useVenueToastStore((s) => s.notice);
  const showNotice = useVenueToastStore((s) => s.showNotice);
  const { onSuccess, onDanger } = useThemeColors();

  useEffect(() => {
    if (!notice) return undefined;
    AccessibilityInfo.announceForAccessibility(notice.text);
    const timer = setTimeout(() => showNotice(null), TOAST_NOTICE_MS);
    return () => clearTimeout(timer);
  }, [notice, showNotice]);

  if (!notice) return null;
  const success = notice.tone === 'success';
  // The ink over a status fill is the on-semantic colour.
  const ink = success ? onSuccess : onDanger;
  return (
    <XStack
      testID="toast-notice"
      role="button"
      tabIndex={0}
      aria-label={notice.text}
      onPress={() => showNotice(null)}
      alignItems="center"
      gap={spacing.sm}
      padding={spacing.md}
      borderRadius={radii.md}
      backgroundColor={success ? '$success' : '$warning'}
      pressStyle={PRESS_STYLE.control}
    >
      <MaterialIcons
        name={success ? 'check-circle-outline' : 'warning-amber'}
        size={20}
        color={ink}
      />
      <Text flex={1} fontSize={14} color={success ? '$onSuccess' : '$onDanger'}>
        {notice.text}
      </Text>
    </XStack>
  );
}
