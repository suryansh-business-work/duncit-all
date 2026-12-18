import { Text, XStack, YStack } from 'tamagui';

import { useTranslation } from '@/hooks/useTranslation';

import { CAMERA_STATUS_COPY } from './cameraCopy';
import type { CameraListItem } from './useCameras';

/** A camera's state as a coloured dot and its plain word. */
export function CameraStatus({
  status,
  testID,
}: Readonly<{ status: CameraListItem['status']; testID: string }>) {
  const { t } = useTranslation();
  const copy = CAMERA_STATUS_COPY[status];
  return (
    <XStack testID={testID} alignItems="center" gap={6}>
      <YStack width={10} height={10} borderRadius={5} backgroundColor={copy.color} />
      <Text fontSize={13} fontWeight="600" color={copy.color}>
        {t(copy.labelKey)}
      </Text>
    </XStack>
  );
}
