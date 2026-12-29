import { Text } from 'tamagui';
import { PRESS_STYLE } from '@duncit/buttons-native';

interface Props {
  testID: string;
  label: string;
  onPress: () => void;
}

/** A centred text action under an auth step: "Change number", "Use password instead". */
export function AuthLink({ testID, label, onPress }: Readonly<Props>) {
  return (
    <Text
      testID={testID}
      role="button"
      tabIndex={0}
      onPress={onPress}
      pressStyle={PRESS_STYLE.inline}
      paddingVertical={12}
      textAlign="center"
      fontSize={14}
      fontWeight="700"
      color="$accent"
    >
      {label}
    </Text>
  );
}
