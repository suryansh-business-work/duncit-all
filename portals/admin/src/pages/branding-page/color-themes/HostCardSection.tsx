import { Stack, Typography } from '@mui/material';
import { useTranslation } from '@duncit/shell';
import MediaPickerField from '../../../components/MediaPickerField';
import type { BrandingFormState } from '../queries';

interface Props {
  form: BrandingFormState;
  setForm: (next: BrandingFormState) => void;
}

/**
 * Branding → the picture on the home "Host your own pod" card (mWeb and the
 * member app). Raster only: the upload pipeline refuses SVG. Blank shows the
 * card without a picture.
 */
export default function HostCardSection({ form, setForm }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <Stack spacing={1.5}>
      <Typography variant="caption" sx={{ color: 'text.secondary' }}>
        {t('admin.branding.hostCardHint')}
      </Typography>
      <MediaPickerField
        label={t('admin.branding.hostCardImage')}
        value={form.home_host_cta_image_url}
        onChange={(url) => setForm({ ...form, home_host_cta_image_url: url })}
        folder="/branding/home"
        accept="image/png,image/webp,image/jpeg"
        helperText={t('admin.branding.hostCardImageSize')}
      />
    </Stack>
  );
}
