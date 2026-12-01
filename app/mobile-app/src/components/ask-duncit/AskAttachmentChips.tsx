import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack } from 'tamagui';
import type { AskDuncitAttachmentView } from '@duncit/utils';

import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import { AskIconButton } from './AskIconButton';

interface Props {
  files: readonly AskDuncitAttachmentView[];
  onRemove: (url: string) => void;
}

/** The files waiting above the message box, each with its remove button. */
export function AskAttachmentChips({ files, onRemove }: Readonly<Props>) {
  const { t } = useTranslation();
  const { muted } = useThemeColors();
  if (!files.length) return null;
  return (
    <XStack flexWrap="wrap" gap={8}>
      {files.map((file) => (
        <XStack
          key={file.url}
          alignItems="center"
          gap={4}
          backgroundColor="$soft"
          borderRadius={999}
          paddingLeft={12}
        >
          <MaterialIcons name="insert-drive-file" size={14} color={muted} />
          <Text fontSize={12} color="$color" numberOfLines={1} maxWidth={140}>
            {file.name}
          </Text>
          <AskIconButton
            icon="close"
            size={14}
            label={t('mweb.common.removeAttachment')}
            onPress={() => onRemove(file.url)}
          />
        </XStack>
      ))}
    </XStack>
  );
}
