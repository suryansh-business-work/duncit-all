import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';
import { PRESS_STYLE } from '@duncit/buttons-native';
import { brandStepLabels, type BrandStepProblems } from '@duncit/forms/schemas';
import { BRAND_WIZARD_STEPS, type BrandStepState } from '@duncit/utils';

import { SurfaceCard } from '@/components/SurfaceCard';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';

interface Props {
  active: number;
  states: BrandStepState[];
  problems: BrandStepProblems;
  /** An approved or submitted brand may be read in any order. */
  locked: boolean;
  onOpen: (index: number) => void;
}

const statusKey = (state: BrandStepState) => {
  if (state.complete) return 'partners.brandWizard.stepDone';
  return state.required ? 'partners.brandWizard.stepPending' : 'partners.brandWizard.stepOptional';
};

/**
 * Every step with where it stands and what is wrong on it. A finished step, an
 * earlier one or one with a problem opens again on a press. Web twin:
 * BrandWizardStepper.
 */
export function WizardStepList({ active, states, problems, locked, onOpen }: Readonly<Props>) {
  const { t } = useTranslation();
  const { muted, success, danger } = useThemeColors();
  const labels = brandStepLabels(t);
  return (
    <SurfaceCard padding={0} paddingVertical={4} overflow="hidden" testID="brand-wizard-steps">
      {states.map((state, index) => {
        const { key } = BRAND_WIZARD_STEPS[index]!;
        const messages = problems[key];
        const wrong = messages.length > 0;
        const current = index === active;
        const openable = !current && (locked || wrong || index < active || state.complete);
        const status = t(statusKey(state));
        const icon = state.complete ? 'check-circle' : 'radio-button-unchecked';
        const tint = state.complete ? success : muted;
        return (
          <XStack
            key={key}
            testID={`brand-wizard-step-${key}`}
            role="button"
            tabIndex={0}
            aria-label={[labels[key], status, ...messages].join(', ')}
            aria-current={current ? 'step' : undefined}
            aria-disabled={!openable}
            onPress={openable ? () => onOpen(index) : undefined}
            pressStyle={openable ? PRESS_STYLE.surface : undefined}
            alignItems="center"
            gap={12}
            minHeight={52}
            paddingHorizontal={16}
            paddingVertical={10}
            borderTopWidth={index === 0 ? 0 : 1}
            borderColor="$borderColor"
            backgroundColor={current ? '$soft' : undefined}
          >
            <MaterialIcons
              name={wrong ? 'error-outline' : icon}
              size={20}
              color={wrong ? danger : tint}
            />
            <YStack flex={1} gap={2}>
              <Text fontSize={14} fontWeight={current ? '700' : '500'} color="$color">
                {labels[key]}
              </Text>
              {messages.map((message) => (
                <Text key={message} fontSize={12} color="$danger">
                  {message}
                </Text>
              ))}
            </YStack>
            <Text fontSize={12} color="$muted">
              {status}
            </Text>
          </XStack>
        );
      })}
    </SurfaceCard>
  );
}
