import type { ComponentProps } from 'react';
import { MaterialIcons } from '@expo/vector-icons';
import { Text, YStack } from 'tamagui';

import { DuncitButton } from '@/components/DuncitButton';
import { SurfaceCard } from '@/components/SurfaceCard';
import { useThemeColors } from '@/hooks/useThemeColors';

type IconName = ComponentProps<typeof MaterialIcons>['name'];

interface Props {
  /** The one icon — drawn in the accent on a soft disc. */
  icon: IconName;
  /** The one line the empty state says. */
  title: string;
  testID: string;
  /** Optional muted line right under the title. */
  hint?: string;
  /** Optional CTA; needs `onAction`. */
  actionLabel?: string;
  onAction?: () => void;
  actionTestID?: string;
  /** Optional glyph before the CTA's label. */
  actionIcon?: IconName;
}

/**
 * The calm empty state every list shares: a card with one icon on a soft disc,
 * a bold line (with an optional hint under it) and an optional full-width pill.
 * mWeb twin: components/EmptyState.
 */
export function EmptyState({
  icon,
  title,
  testID,
  hint,
  actionLabel,
  onAction,
  actionTestID,
  actionIcon,
}: Readonly<Props>) {
  const { primary, onPrimary } = useThemeColors();
  return (
    <SurfaceCard testID={testID} gap={12} paddingVertical={24} paddingHorizontal={16}>
      <YStack
        width={40}
        height={40}
        borderRadius={20}
        alignItems="center"
        justifyContent="center"
        backgroundColor="$primarySoft"
      >
        <MaterialIcons name={icon} size={24} color={primary} />
      </YStack>
      {/* An empty list is the answer to a load — `status` lets web screen
          readers hear it arrive without moving focus (WCAG 4.1.3). */}
      <YStack gap={4}>
        <Text
          testID={`${testID}-title`}
          role="status"
          fontSize={19}
          lineHeight={26}
          fontWeight="700"
          color="$color"
          textAlign="center"
        >
          {title}
        </Text>
        {hint ? (
          <Text testID={`${testID}-hint`} fontSize={14} color="$muted" textAlign="center">
            {hint}
          </Text>
        ) : null}
      </YStack>
      {actionLabel && onAction ? (
        <DuncitButton
          testID={actionTestID}
          label={actionLabel}
          onPress={onAction}
          icon={
            actionIcon ? <MaterialIcons name={actionIcon} size={20} color={onPrimary} /> : undefined
          }
          size="lg"
          fullWidth
        />
      ) : null}
    </SurfaceCard>
  );
}
