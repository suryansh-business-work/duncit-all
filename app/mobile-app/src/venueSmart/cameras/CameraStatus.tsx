import { Text, XStack, YStack } from 'tamagui';

import { useTranslation } from '@/hooks/useTranslation';

import { cameraStatusCopy, type StatusCamera } from './cameraCopy';

/** A camera's state as a coloured dot and its plain word. */
export function CameraStatus({
  camera,
  testID,
}: Readonly<{ camera: StatusCamera; testID: string }>) {
  const { t } = useTranslation();
  const copy = cameraStatusCopy(camera);
  return (
    <XStack testID={testID} alignItems="center" gap={6}>
      <YStack width={10} height={10} borderRadius={5} backgroundColor={copy.color} />
      <Text fontSize={13} fontWeight="600" color={copy.color}>
        {t(copy.labelKey)}
      </Text>
    </XStack>
  );
}
