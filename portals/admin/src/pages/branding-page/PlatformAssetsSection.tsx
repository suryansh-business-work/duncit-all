import { Stack, Typography } from '@mui/material';
import MediaPickerField from '../../components/MediaPickerField';
import SplashMediaField from './SplashMediaField';
import type { BrandingFormState, PlatformPrefix } from './queries';
import { useTranslation } from '@duncit/shell';

interface SizeGuide {
  favicon: string;
  logo: string;
  splashImage: string;
  splashVideo: string;
  note?: string;
}

interface Props {
  prefix: PlatformPrefix;
  sizes: SizeGuide;
  form: BrandingFormState;
  setForm: (next: BrandingFormState) => void;
}

/**
 * One platform's asset set (favicon · logo · splash) for the Branding
 * accordions — reused for mWeb (1A), Mobile App (1B) and Portals (1C). The
 * splash supports an image or a video, with a second one for unfolded phones
 * and tablets on the two apps; recommended sizes are spelled out per
 * field so uploads are consistent.
 */
export default function PlatformAssetsSection({ prefix, sizes, form, setForm }: Readonly<Props>) {
  const { t } = useTranslation();
  const faviconKey = `${prefix}_favicon_url` as const;
  const logoKey = `${prefix}_logo_url` as const;
  const splashKey = `${prefix}_splash_url` as const;
  const splashTypeKey = `${prefix}_splash_type` as const;

  const update = (key: keyof BrandingFormState, value: string) =>
    setForm({ ...form, [key]: value });

  return (
    <Stack spacing={2.5}>
      {sizes.note && (
        <Typography variant="caption" sx={{
          color: "text.secondary"
        }}>
          {sizes.note}
        </Typography>
      )}

      <MediaPickerField
        label={t('admin.branding.favicon')}
        value={form[faviconKey]}
        onChange={(url) => update(faviconKey, url)}
        folder={`/branding/${prefix}`}
        accept="image/*"
        helperText={sizes.favicon}
      />

      <MediaPickerField
        label={t('admin.branding.assetLogo')}
        value={form[logoKey]}
        onChange={(url) => update(logoKey, url)}
        folder={`/branding/${prefix}`}
        accept="image/*"
        helperText={sizes.logo}
      />

      <SplashMediaField
        heading={t('admin.branding.splash')}
        labels={{ image: t('admin.branding.splashImage'), video: t('admin.branding.splashVideo') }}
        hints={{ image: sizes.splashImage, video: sizes.splashVideo }}
        url={form[splashKey]}
        type={form[splashTypeKey]}
        folder={`/branding/${prefix}`}
        previewRatio={9 / 16}
        onUrl={(url) => update(splashKey, url)}
        onType={(type) => update(splashTypeKey, type)}
      />

      {/* The consoles draw one landscape splash; only the two apps meet a fold. */}
      {prefix !== 'portals' && (
        <SplashMediaField
          heading={t('admin.branding.splashFold')}
          labels={{ image: t('admin.branding.splashFoldImage'), video: t('admin.branding.splashFoldVideo') }}
          hints={{ image: t('admin.branding.splashFoldImageHint'), video: t('admin.branding.splashFoldVideoHint') }}
          url={form[`${prefix}_splash_fold_url`]}
          type={form[`${prefix}_splash_fold_type`]}
          folder={`/branding/${prefix}`}
          previewRatio={9 / 10}
          onUrl={(url) => update(`${prefix}_splash_fold_url`, url)}
          onType={(type) => update(`${prefix}_splash_fold_type`, type)}
        />
      )}
    </Stack>
  );
}
