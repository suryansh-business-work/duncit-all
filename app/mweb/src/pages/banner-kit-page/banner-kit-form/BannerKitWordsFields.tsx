import { useController } from 'react-hook-form';
import { Stack } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { RhfTextField } from '@duncit/forms';
import { useTranslation } from '../../../i18n/useTranslation';
import { BANNER_KIT_LIMITS, type BannerKitControl } from './banner-kit.types';

/** The kit's words and colour: tagline, bio and brand colour. */
export default function BannerKitWordsFields({ control }: Readonly<{ control: BannerKitControl }>) {
  const { t } = useTranslation();
  const color = useController({ control, name: 'brand_color' });

  return (
    <Stack spacing={2} sx={{ pt: 1 }}>
      <RhfTextField
        control={control}
        name="tagline"
        label={t('shell.bannerKit.tagline')}
        size="small"
        slotProps={{
          htmlInput: { maxLength: BANNER_KIT_LIMITS.tagline, 'data-testid': 'banner-kit-tagline' },
        }}
      />
      <RhfTextField
        control={control}
        name="bio"
        label={t('shell.bannerKit.bio')}
        size="small"
        multiline
        minRows={3}
        slotProps={{
          htmlInput: { maxLength: BANNER_KIT_LIMITS.bio, 'data-testid': 'banner-kit-bio' },
        }}
      />
      <Stack direction="row" spacing={1} sx={{ alignItems: 'flex-start' }}>
        <RhfTextField
          control={control}
          name="brand_color"
          label={t('shell.bannerKit.brandColor')}
          hint={t('shell.bannerKit.brandColorHint')}
          size="small"
          slotProps={{
            htmlInput: {
              autoCapitalize: 'none',
              spellCheck: false,
              'data-testid': 'banner-kit-color',
            },
          }}
        />
        <DuncitButton
          size="small"
          disabled={!color.field.value}
          onClick={() => color.field.onChange('')}
          data-testid="banner-kit-clear-color"
        >
          {t('shell.bannerKit.clearColor')}
        </DuncitButton>
      </Stack>
    </Stack>
  );
}
