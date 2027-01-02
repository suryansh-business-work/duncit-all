import { MaterialIcons } from '@expo/vector-icons';
import { ScrollView, Text, XStack } from 'tamagui';
import { PRESS_STYLE } from '@duncit/buttons-native';
import {
  sectionsForMode,
  type EditableSectionKey,
  type RegisterVenueMode,
  type SectionState,
  type VenueSectionKey,
} from '@duncit/forms/schemas';

import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';

interface Props {
  mode: RegisterVenueMode;
  active: VenueSectionKey;
  sectionState: Record<EditableSectionKey, SectionState>;
  onSelect: (section: VenueSectionKey) => void;
}

/** The form's sections, each ticked once nothing in it is left to fix. Web twin: SectionRail. */
export function SectionTabs({ mode, active, sectionState, onSelect }: Readonly<Props>) {
  const { t } = useTranslation();
  const { muted, success, onPrimary } = useThemeColors();
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      role="tablist"
      aria-label={t('partners.registerVenuePage.registrationSections')}
      contentContainerStyle={{ gap: 8 }}
    >
      {sectionsForMode(mode).map(({ key, labelKey, hintKey }) => {
        const selected = key === active;
        const done = sectionState[key as EditableSectionKey];
        const label = t(labelKey);
        // The tick is the only sign a section is done, so it is read out too.
        const state = done
          ? t(
              done === 'complete'
                ? 'partners.a11y.sectionComplete'
                : 'partners.a11y.sectionIncomplete',
            )
          : '';
        const tint = done === 'complete' ? success : muted;
        return (
          <XStack
            key={key}
            testID={`register-venue-section-${key}`}
            role="tab"
            aria-label={[label, state].filter(Boolean).join(', ')}
            accessibilityHint={t(hintKey)}
            aria-selected={selected}
            tabIndex={0}
            onPress={() => onSelect(key)}
            alignItems="center"
            gap={8}
            minHeight={44}
            paddingHorizontal={12}
            borderRadius={999}
            borderWidth={1}
            borderColor={selected ? '$primary' : '$borderColor'}
            backgroundColor={selected ? '$primary' : '$surface'}
            pressStyle={PRESS_STYLE.control}
          >
            {done ? (
              <MaterialIcons
                name={done === 'complete' ? 'check-circle' : 'radio-button-unchecked'}
                size={16}
                color={selected ? onPrimary : tint}
              />
            ) : null}
            <Text fontSize={13} fontWeight="600" color={selected ? '$onPrimary' : '$color'}>
              {label}
            </Text>
          </XStack>
        );
      })}
    </ScrollView>
  );
}
