import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack } from 'tamagui';
import { PRESS_STYLE } from '@duncit/buttons-native';

import { useThemeColors } from '@/hooks/useThemeColors';

interface Props {
  testID: string;
  label: string;
  selected: boolean;
  /** Multi-select questions are read as tick boxes; single-select ones as radios. */
  multi: boolean;
  onPress: () => void;
}

/**
 * One MCQ answer as its own card: the option in ink, the chosen one outlined
 * in the brand colour with a green check. Read as a checkbox or a radio, the
 * two controls mWeb's SurveyQuestionField renders with MUI.
 */
export function SurveyOption({ testID, label, selected, multi, onPress }: Readonly<Props>) {
  const { success } = useThemeColors();

  return (
    <XStack
      testID={testID}
      role={multi ? 'checkbox' : 'radio'}
      aria-checked={selected}
      aria-label={label}
      tabIndex={0}
      onPress={onPress}
      minHeight={52}
      alignItems="center"
      gap={8}
      paddingHorizontal={16}
      paddingVertical={12}
      borderRadius={16}
      borderWidth={2}
      borderColor={selected ? '$primary' : '$borderColor'}
      backgroundColor="$surface"
      pressStyle={PRESS_STYLE.row}
    >
      <Text flex={1} fontSize={14} fontWeight="600" color="$color">
        {label}
      </Text>
      {selected ? (
        <MaterialIcons name="check-circle" size={22} color={success} aria-hidden />
      ) : null}
    </XStack>
  );
}
