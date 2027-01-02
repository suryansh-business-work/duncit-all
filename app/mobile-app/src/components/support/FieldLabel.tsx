import { Text } from 'tamagui';

/** A labelled field's caption, above its input. */
export function FieldLabel({ children }: Readonly<{ children: string }>) {
  return (
    <Text fontSize={12.5} fontWeight="600" color="$muted">
      {children}
    </Text>
  );
}
