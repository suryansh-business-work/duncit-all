import { Controller } from 'react-hook-form';
import { FormControlLabel, Stack, Switch } from '@mui/material';
import { RhfTextField } from '@duncit/forms';
import { SingleImageUploadField } from '@duncit/media-picker';
import { HelpTip } from '@duncit/ui';
import { useTranslation } from '../../../i18n/useTranslation';
import type { BannerKitControl } from './banner-kit.types';

interface Props {
  control: BannerKitControl;
  /** The upload folder the logo is filed under (`/venues`, `/hosts/photo`). */
  folder: string;
}

/** The kit's logo and Instagram account, and whether it may be invited to collab. */
export default function BannerKitIdentityFields({ control, folder }: Readonly<Props>) {
  const { t } = useTranslation();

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
    </Stack>
  );
}
