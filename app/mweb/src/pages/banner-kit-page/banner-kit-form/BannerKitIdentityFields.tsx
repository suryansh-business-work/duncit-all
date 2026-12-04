import { Controller, useController } from 'react-hook-form';
import { FormControlLabel, Stack, Switch } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { RhfTextField } from '@duncit/forms';
import { SingleImageUploadField } from '@duncit/media-picker';
import { HelpTip } from '@duncit/ui';
import { useTranslation } from '../../../i18n/useTranslation';
import { BANNER_KIT_LIMITS, type BannerKitControl } from './banner-kit.types';

interface Props {
  control: BannerKitControl;
  /** The upload folder the logo is filed under (`/venues`, `/hosts/photo`). */
  folder: string;
}

/** The kit's logo, Instagram account (and whether it may be invited to collab), tagline, bio and brand colour. */
export default function BannerKitIdentityFields({ control, folder }: Readonly<Props>) {
  const { t } = useTranslation();
  const color = useController({ control, name: 'brand_color' });

  return (
    <Stack spacing={2} data-testid="banner-kit-identity">
      <Controller
        control={control}
        name="logo_url"
        render={({ field: logo }) => (
          <SingleImageUploadField
            variant="avatar"
            shape="square"
            folder={folder}
            label={t('shell.bannerKit.logo')}
            helperText={t('shell.bannerKit.logoHint')}
            value={logo.value}
            onChange={logo.onChange}
            uploadTestId="banner-kit-logo-upload"
          />
        )}
      />
      <RhfTextField
        control={control}
        name="instagram_handle"
        label={t('shell.bannerKit.instagram')}
        hint={t('shell.bannerKit.instagramHint')}
        size="small"
        slotProps={{ htmlInput: { autoCapitalize: 'none', spellCheck: false, 'data-testid': 'banner-kit-instagram' } }}
      />
      <Stack direction="row" sx={{ alignItems: 'center' }}>
        <Controller
          control={control}
          name="collab_opt_in"
          render={({ field: collab }) => (
            <FormControlLabel
              label={t('shell.bannerKit.collab')}
              control={
                <Switch checked={collab.value} onChange={(_event, on) => collab.onChange(on)} />
              }
            />
          )}
        />
        <HelpTip title={t('shell.bannerKit.collabHelp')} label={t('shell.bannerKit.collab')} />
      </Stack>
      <RhfTextField
        control={control}
        name="tagline"
        label={t('shell.bannerKit.tagline')}
        size="small"
        slotProps={{ htmlInput: { maxLength: BANNER_KIT_LIMITS.tagline, 'data-testid': 'banner-kit-tagline' } }}
      />
      <RhfTextField
        control={control}
        name="bio"
        label={t('shell.bannerKit.bio')}
        size="small"
        multiline
        minRows={3}
        slotProps={{ htmlInput: { maxLength: BANNER_KIT_LIMITS.bio, 'data-testid': 'banner-kit-bio' } }}
      />
      <Stack direction="row" spacing={1} sx={{ alignItems: 'flex-start' }}>
        <RhfTextField
          control={control}
          name="brand_color"
          label={t('shell.bannerKit.brandColor')}
          hint={t('shell.bannerKit.brandColorHint')}
          size="small"
          slotProps={{ htmlInput: { autoCapitalize: 'none', spellCheck: false, 'data-testid': 'banner-kit-color' } }}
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
