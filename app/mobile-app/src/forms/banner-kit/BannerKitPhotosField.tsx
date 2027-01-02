import { useFieldArray, useWatch, type Control } from 'react-hook-form';
import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';
import { bannerKitPhotoEntries, type BannerKitValues } from '@duncit/forms/schemas';

import { spacing } from '@duncit/auth-tokens';
import { DuncitButton } from '@/components/DuncitButton';
import { MediaUploadField } from '@/components/create-pod/MediaUploadField';
import { splitLines } from '@/components/create-pod/MediaUploadField/mediaUploadHelpers';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import { BannerKitPhotoRow } from './BannerKitPhotoRow';
import { photosForUrls, type BannerKitPhotoList } from './banner-kit.types';

interface Props {
  control: Control<BannerKitValues>;
  name: BannerKitPhotoList;
  label: string;
  hint: string;
  max: number;
  /** The upload folder (`/venues`, `/hosts/photo`). */
  folder: string;
  /** Offered with "Use suggested photos"; omit for a list with nothing on file. */
  suggested?: readonly string[];
}

/**
 * One ordered photo list of the kit — added from the device or the stock
 * library through the app's upload field, each with its caption, moved up and
 * down, removed; or filled in one press from the photos already on file.
 */
export function BannerKitPhotosField(props: Readonly<Props>) {
  const { control, name, label, hint, max, folder, suggested = [] } = props;
  const { t } = useTranslation();
  const { primary } = useThemeColors();
  const { fields, remove, move, replace } = useFieldArray({ control, name });
  const photos = useWatch({ control, name });
  const testID = `banner-kit-${name}`;

  return (
    <YStack gap={8} testID={testID}>
      <XStack gap={spacing.sm} justifyContent="space-between" alignItems="baseline">
        <Text flexShrink={1} fontSize={14} fontWeight="600" color="$color" role="heading">
          {label}
        </Text>
        <Text testID={`${testID}-count`} fontSize={12} color="$muted">
          {t('shell.bannerKit.photoCount', { vars: { count: fields.length, max } })}
        </Text>
      </XStack>
      <Text fontSize={12} color="$muted">
        {hint}
      </Text>
      {fields.length === 0 ? (
        <Text testID={`${testID}-empty`} fontSize={14} color="$muted">
          {t('shell.bannerKit.noPhotos')}
        </Text>
      ) : null}
      {fields.map((field, index) => (
        <BannerKitPhotoRow
          key={field.id}
          control={control}
          name={name}
          index={index}
          url={field.url}
          last={index === fields.length - 1}
          onMove={move}
          onRemove={remove}
        />
      ))}
      <MediaUploadField
        label={t('shell.bannerKit.addPhotos')}
        pickerTitle={label}
        folder={folder}
        maxImages={max}
        value={photos.map((photo) => photo.url).join('\n')}
        onChange={(text) => replace(photosForUrls(photos, splitLines(text)))}
      />
      {suggested.length > 0 ? (
        <XStack>
          <DuncitButton
            testID={`${testID}-suggested`}
            label={t('shell.bannerKit.useSuggested')}
            icon={<MaterialIcons name="auto-awesome" size={18} color={primary} />}
            onPress={() => replace(bannerKitPhotoEntries(suggested, max))}
            variant="ghost"
            size="sm"
          />
        </XStack>
      ) : null}
    </YStack>
  );
}
