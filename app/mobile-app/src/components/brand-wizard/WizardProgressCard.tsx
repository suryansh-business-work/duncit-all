import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';
import { radii, spacing } from '@duncit/auth-tokens';
import { PRESS_STYLE } from '@duncit/buttons-native';

import { SurfaceCard } from '@/components/SurfaceCard';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';

interface Props {
  /** The open step, numbered. */
  title: string;
  percent: number;
  /** What is wrong on any step, so it is seen while the sheet is closed. */
  messages: readonly string[];
  onOpen: () => void;
}

/** Where the wizard stands; a press opens every step. Web twin: brand-wizard-page/WizardProgressCard. */
export function WizardProgressCard({ title, percent, messages, onOpen }: Readonly<Props>) {
  const { t } = useTranslation();
  const { color } = useThemeColors();
  const progress = t('partners.brandWizard.progress', { vars: { percent } });
  return (
    <SurfaceCard padding={spacing.card} gap={spacing.sm}>
      <XStack
        role="button"
        tabIndex={0}
        testID="brand-wizard-all-steps"
        onPress={onOpen}
        pressStyle={PRESS_STYLE.surface}
        alignItems="center"
        gap={spacing.md}
        minHeight={44}
      >
        <YStack flex={1}>
          <Text role="heading" fontSize={16} fontWeight="700" color="$color">
            {title}
          </Text>
          <Text fontSize={13} color="$muted">
            {t('partners.brandWizard.progressAllSteps', { vars: { percent } })}
          </Text>
        </YStack>
        <MaterialIcons name="expand-more" size={24} color={color} />
      </XStack>
      <YStack
        testID="brand-wizard-progress"
        role="progressbar"
        aria-label={progress}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
        height={8}
        borderRadius={radii.pill}
        overflow="hidden"
        backgroundColor="$borderColor"
      >
        <YStack
          height={8}
          width={`${percent}%`}
          borderRadius={radii.pill}
          backgroundColor="$primary"
        />
      </YStack>
      {messages.length > 0 ? (
        <YStack testID="brand-wizard-progress-errors" gap={spacing.xs}>
          {messages.map((message) => (
            <Text key={message} role="alert" fontSize={12} color="$danger">
              {message}
            </Text>
          ))}
        </YStack>
      ) : null}
    </SurfaceCard>
  );
}
