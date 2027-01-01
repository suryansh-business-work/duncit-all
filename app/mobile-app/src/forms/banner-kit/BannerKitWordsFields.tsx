import { useController, type Control } from 'react-hook-form';
import { YStack } from 'tamagui';
import { BANNER_KIT_LIMITS, type BannerKitValues } from '@duncit/forms/schemas';

import { DuncitButton } from '@/components/DuncitButton';
import { FormTextField } from '@/components/FormTextField';
import { useTranslation } from '@/hooks/useTranslation';

/** The kit's words and colour: tagline, bio and brand colour. */
export function BannerKitWordsFields({ control }: Readonly<{ control: Control<BannerKitValues> }>) {
  const { t } = useTranslation();
  const color = useController({ control, name: 'brand_color' });

  return (
    <YStack gap={16}>
      <FormTextField
        control={control}
        name="tagline"
        label={t('shell.bannerKit.tagline')}
        maxLength={BANNER_KIT_LIMITS.tagline}
      />
      <FormTextField
        control={control}
        name="bio"
        label={t('shell.bannerKit.bio')}
        maxLength={BANNER_KIT_LIMITS.bio}
        multiline
        numberOfLines={3}
      />
      <FormTextField
        control={control}
        name="brand_color"
        label={t('shell.bannerKit.brandColor')}
        hint={t('shell.bannerKit.brandColorHint')}
        autoCapitalize="none"
        labelAction={
          <DuncitButton
            testID="banner-kit-clear-color"
            label={t('shell.bannerKit.clearColor')}
            onPress={() => color.field.onChange('')}
            disabled={!color.field.value}
            variant="ghost"
            size="sm"
          />
        }
      />
    </YStack>
  );
}
