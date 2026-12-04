import { useController, type Control } from 'react-hook-form';
import { Text, YStack } from 'tamagui';
import { BANNER_KIT_LIMITS, type BannerKitValues } from '@duncit/forms/schemas';

import { DuncitButton } from '@/components/DuncitButton';
import { FormTextField } from '@/components/FormTextField';
import { InfoTip } from '@/components/InfoTip';
import { ToggleRow } from '@/components/ToggleRow';
import { MediaUploadField } from '@/components/create-pod/MediaUploadField';
import { splitLines } from '@/components/create-pod/MediaUploadField/mediaUploadHelpers';
import { useTranslation } from '@/hooks/useTranslation';

interface Props {
  control: Control<BannerKitValues>;
  /** The upload folder the logo is filed under (`/venues`, `/hosts/photo`). */
  folder: string;
}

/** The kit's logo, Instagram account (and whether it may be invited to collab), tagline, bio and brand colour. */
export function BannerKitIdentityFields({ control, folder }: Readonly<Props>) {
  const { t } = useTranslation();
  const logo = useController({ control, name: 'logo_url' });
  const collab = useController({ control, name: 'collab_opt_in' });
  const color = useController({ control, name: 'brand_color' });

  return (
    <YStack gap={16}>
      <YStack gap={4} testID="banner-kit-logo">
        <MediaUploadField
          label={t('shell.bannerKit.logo')}
          pickerTitle={t('shell.bannerKit.logo')}
          folder={folder}
          maxImages={1}
          value={logo.field.value}
          onChange={(text) => logo.field.onChange(splitLines(text)[0] ?? '')}
        />
        <Text fontSize={12} color="$muted">
          {t('shell.bannerKit.logoHint')}
        </Text>
      </YStack>
      <FormTextField
        control={control}
        name="instagram_handle"
        label={t('shell.bannerKit.instagram')}
        hint={t('shell.bannerKit.instagramHint')}
        autoCapitalize="none"
      />
      <ToggleRow
        testID="banner-kit-collab"
        label={t('shell.bannerKit.collab')}
        value={collab.field.value}
        onChange={collab.field.onChange}
        labelAction={
          <InfoTip
            testID="banner-kit-collab-info"
            title={t('shell.bannerKit.collab')}
            text={t('shell.bannerKit.collabHelp')}
          />
        }
      />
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
