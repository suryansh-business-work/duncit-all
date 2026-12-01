import { Text, XStack, YStack } from 'tamagui';
import { PRESS_STYLE } from '@duncit/buttons-native';
import {
  TUTORIAL_LANGUAGE_OPTIONS,
  TUTORIAL_SHOW_OPTIONS,
  tutorialSheetFilterCount,
  type TutorialFilters,
} from '@duncit/utils';

import { DuncitButton } from '@/components/DuncitButton';
import { DuncitDialog } from '@/components/DuncitDialog';
import { useTranslation } from '@/hooks/useTranslation';

interface Choice<T extends string> {
  value: T | '';
  labelKey: string;
}

interface ChoiceRowProps<T extends string> {
  label: string;
  testID: string;
  choices: readonly Choice<T>[];
  value: T | '';
  onPick: (value: T | '') => void;
}

function ChoiceRow<T extends string>({
  label,
  testID,
  choices,
  value,
  onPick,
}: Readonly<ChoiceRowProps<T>>) {
  const { t } = useTranslation();
  return (
    <YStack gap={8}>
      <Text role="heading" fontSize={13} fontWeight="600" color="$muted">
        {label}
      </Text>
      <XStack gap={8} flexWrap="wrap" role="group" aria-label={label}>
        {choices.map((choice) => {
          const selected = value === choice.value;
          return (
            <XStack
              key={choice.value || 'all'}
              testID={`${testID}-${choice.value || 'all'}`}
              role="button"
              tabIndex={0}
              aria-pressed={selected}
              onPress={() => onPick(choice.value)}
              pressStyle={PRESS_STYLE.control}
              hitSlop={4}
              height={36}
              paddingHorizontal={14}
              borderRadius={999}
              alignItems="center"
              backgroundColor={selected ? '$primary' : '$soft'}
            >
              <Text fontSize={13} fontWeight="600" color={selected ? '$onPrimary' : '$color'}>
                {t(choice.labelKey)}
              </Text>
            </XStack>
          );
        })}
      </XStack>
    </YStack>
  );
}

interface Props {
  open: boolean;
  filters: TutorialFilters;
  onChange: (next: Partial<TutorialFilters>) => void;
  onClose: () => void;
}

/** Language and what to show. mWeb twin: LearningsFilterSheet. */
export function TutorialFilterSheet({ open, filters, onChange, onClose }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <DuncitDialog
      open={open}
      onClose={onClose}
      testID="tutorials-filter-sheet"
      title={t('mweb.tutorials.filtersTitle')}
      closeLabel={t('mweb.tutorials.menuClose')}
      footer={
        <XStack gap={8}>
          <DuncitButton
            testID="tutorials-filter-clear"
            label={t('mweb.tutorials.clearFilters')}
            variant="ghost"
            disabled={tutorialSheetFilterCount(filters) === 0}
            onPress={() => onChange({ language: '', show: '' })}
          />
          <YStack flex={1}>
            <DuncitButton
              testID="tutorials-filter-apply"
              label={t('mweb.tutorials.showResults')}
              fullWidth
              onPress={onClose}
            />
          </YStack>
        </XStack>
      }
    >
      <YStack gap={16}>
        <ChoiceRow
          label={t('mweb.tutorials.languageLabel')}
          testID="tutorials-language"
          choices={[
            { value: '', labelKey: 'mweb.tutorials.allTopics' },
            ...TUTORIAL_LANGUAGE_OPTIONS,
          ]}
          value={filters.language}
          onPick={(language) => onChange({ language })}
        />
        <ChoiceRow
          label={t('mweb.tutorials.showLabel')}
          testID="tutorials-show"
          choices={[{ value: '', labelKey: 'mweb.tutorials.showAll' }, ...TUTORIAL_SHOW_OPTIONS]}
          value={filters.show}
          onPick={(show) => onChange({ show })}
        />
      </YStack>
    </DuncitDialog>
  );
}
