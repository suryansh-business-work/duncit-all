import { YStack } from 'tamagui';

/** The dark see-through layer behind text on a video. A layer of its own, so the text over it stays solid. */
export function TutorialGlass({ radius }: Readonly<{ radius: number }>) {
  return (
    <YStack
      position="absolute"
      top={0}
      right={0}
      bottom={0}
      left={0}
      borderRadius={radius}
      backgroundColor="$background"
      opacity={0.78}
      pointerEvents="none"
    />
  );
}
