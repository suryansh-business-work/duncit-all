import type { Control } from 'react-hook-form';
import { XStack, YStack } from 'tamagui';
import { radii } from '@duncit/auth-tokens';
import { BANNER_KIT_LIMITS, type BannerKitValues } from '@duncit/forms/schemas';

import { AppImage } from '@/components/AppImage';
import { FormTextField } from '@/components/FormTextField';
import { AskIconButton } from '@/components/ask-duncit/AskIconButton';
import { useTranslation } from '@/hooks/useTranslation';
import type { BannerKitPhotoList } from './banner-kit.types';

const THUMB = 56;

interface Props {
  control: Control<BannerKitValues>;
  name: BannerKitPhotoList;
  index: number;
  url: string;
  /** The row is the list's last: it cannot move down. */
  last: boolean;
  onMove: (from: number, to: number) => void;
  onRemove: (index: number) => void;
}

/** One photo of a kit list: its picture, its caption and the buttons that move or remove it. */
export function BannerKitPhotoRow({
  control,
  name,
  index,
  url,
  last,
  onMove,
  onRemove,
}: Readonly<Props>) {
  const { t } = useTranslation();
  const n = index + 1;
  return (
    <XStack gap={10} alignItems="flex-start" testID={`banner-kit-${name}-row-${index}`}>
      <AppImage
        source={{ uri: url }}
        accessibilityLabel={t('shell.bannerKit.photoAlt', { vars: { n } })}
        style={{ width: THUMB, height: THUMB, borderRadius: radii.xs }}
      />
      <YStack flex={1}>
        <FormTextField
          control={control}
          name={`${name}.${index}.caption`}
          label={t('shell.bannerKit.caption')}
          maxLength={BANNER_KIT_LIMITS.caption}
        />
      </YStack>
      <XStack>
        <AskIconButton
          testID={`banner-kit-${name}-up-${index}`}
          icon="arrow-upward"
          label={t('shell.bannerKit.moveUp', { vars: { n } })}
          disabled={index === 0}
          onPress={() => onMove(index, index - 1)}
        />
        <AskIconButton
          testID={`banner-kit-${name}-down-${index}`}
          icon="arrow-downward"
          label={t('shell.bannerKit.moveDown', { vars: { n } })}
          disabled={last}
          onPress={() => onMove(index, index + 1)}
        />
        <AskIconButton
          testID={`banner-kit-${name}-remove-${index}`}
          icon="delete-outline"
          label={t('shell.bannerKit.removePhoto', { vars: { n } })}
          onPress={() => onRemove(index)}
        />
      </XStack>
    </XStack>
  );
}
