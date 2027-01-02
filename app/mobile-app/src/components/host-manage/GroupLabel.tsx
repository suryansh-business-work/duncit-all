import { Text } from 'tamagui';

/** The small uppercase line over a group of cards. mWeb twin: host-manage-page/GroupLabel. */
export function GroupLabel({ text }: Readonly<{ text: string }>) {
  return (
    <Text
      role="heading"
      fontSize={12}
      fontWeight="600"
      letterSpacing={1}
      textTransform="uppercase"
      color="$muted"
      paddingHorizontal={4}
      paddingTop={4}
    >
      {text}
    </Text>
  );
}
