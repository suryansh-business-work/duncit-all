import { Text, XStack } from 'tamagui';

/** A small labelled pill; `done` is the green one ("Contact shared"). */
export function GigPill({ label, done = false }: Readonly<{ label: string; done?: boolean }>) {
  return (
    <XStack paddingHorizontal={10} paddingVertical={4} borderRadius={999} backgroundColor="$soft">
      <Text fontSize={11.5} fontWeight="700" color={done ? '$success' : '$color'}>
        {label}
      </Text>
    </XStack>
  );
}
