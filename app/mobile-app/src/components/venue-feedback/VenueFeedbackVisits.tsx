import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';
import { PRESS_STYLE } from '@duncit/buttons-native';

import type { MyVenueFeedback } from '@/hooks/useVenueFeedback';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import { formatDateTime } from '@/utils/date-format';

interface Props {
  visits: MyVenueFeedback['eligible'];
  value: string;
  onPick: (experienceId: string) => void;
}

/** Which visit the feedback is about: one pick out of the pods the guest checked in to here. */
export function VenueFeedbackVisits({ visits, value, onPick }: Readonly<Props>) {
  const { t } = useTranslation();
  const { accent, muted } = useThemeColors();
  const label = t('venueFeedback.form.pick');
  return (
    <YStack gap={8}>
      <Text fontSize={14} fontWeight="600" color="$color">
        {label}
      </Text>
      <YStack gap={6} role="radiogroup" aria-label={label}>
        {visits.map((visit) => {
          const checked = visit.experience_id === value;
          const when = formatDateTime(visit.at);
          return (
            <XStack
              key={visit.experience_id}
              testID={`venue-feedback-visit-${visit.experience_id}`}
              role="radio"
              aria-checked={checked}
              aria-label={`${visit.title}, ${when}`}
              tabIndex={0}
              onPress={() => onPick(visit.experience_id)}
              pressStyle={PRESS_STYLE.row}
              alignItems="center"
              gap={10}
              minHeight={44}
              paddingHorizontal={12}
              borderRadius={16}
              borderWidth={1}
              borderColor={checked ? '$primary' : '$borderColor'}
              backgroundColor={checked ? '$primarySoft' : '$background'}
            >
              <MaterialIcons
                name={checked ? 'radio-button-checked' : 'radio-button-unchecked'}
                size={20}
                color={checked ? accent : muted}
              />
              <YStack flex={1}>
                <Text fontSize={14} fontWeight="600" color="$color">
                  {visit.title}
                </Text>
                <Text fontSize={12} color="$muted">
                  {when}
                </Text>
              </YStack>
            </XStack>
          );
        })}
      </YStack>
    </YStack>
  );
}
