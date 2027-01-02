import { Text } from 'tamagui';
import { spacing } from '@duncit/auth-tokens';

/** The small capital label over a group of rows. mWeb twin: components/GroupLabel. */
export function GroupLabel({ title, testID }: Readonly<{ title: string; testID?: string }>) {
  return (
    <Text
      testID={testID}
      role="heading"
      fontSize={12}
      fontWeight="700"
      letterSpacing={0.6}
      textTransform="uppercase"
      color="$muted"
      paddingHorizontal={spacing.xs}
    >
      {title}
    </Text>
  );
}
