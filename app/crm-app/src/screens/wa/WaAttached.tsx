import { Text, XStack, YStack } from 'tamagui';
import { waKindKey } from '@duncit/utils';

import { IconButton } from '@/components/mobile/IconButton';
import { SURFACE } from '@/components/surface';
import type { WaMediaValue } from '@/features/wa/waMedia';
import { useTranslation } from '@/hooks/useTranslation';
import { WaMediaPreview } from './WaMediaPreview';

interface Props {
  value: WaMediaValue;
  onRemove: () => void;
  disabled?: boolean;
}

/** The file of the message being written, with a way to take it out. */
export function WaAttached({ value, onRemove, disabled = false }: Readonly<Props>) {
  const { t } = useTranslation();
  if (!value.media_url) return null;
  return (
    <XStack {...SURFACE} gap="$2" alignItems="flex-start" testID="wa-media-attached">
      <YStack flex={1} gap="$1">
        <WaMediaPreview
          kind={value.kind}
          src={value.media_url}
          name={value.file_name}
          alt={t('crmWaGen.media.previewAlt', { vars: { name: value.file_name } })}
        />
        <Text color="$muted" fontSize="$2">
          {t('crmWaGen.media.attached', {
            vars: { kind: t(waKindKey(value.kind)), name: value.file_name },
          })}
        </Text>
      </YStack>
      <IconButton
        icon={{ name: 'delete' }}
        label={t('crmWaGen.media.remove')}
        onPress={onRemove}
        disabled={disabled}
        testID="wa-media-remove"
      />
    </XStack>
  );
}
