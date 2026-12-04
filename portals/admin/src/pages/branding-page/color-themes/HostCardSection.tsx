import { Stack, Typography } from '@mui/material';
import { useTranslation } from '@duncit/shell';
import MediaPickerField from '../../../components/MediaPickerField';
import type { BrandingFormState } from '../queries';

/** The Home card pictures Branding manages, each with its own copy keys. */
const CARDS = {
  host: {
    field: 'home_host_cta_image_url',
    hint: 'admin.branding.hostCardHint',
    label: 'admin.branding.hostCardImage',
    size: 'admin.branding.hostCardImageSize',
  },
  discover: {
    field: 'home_discover_card_image_url',
    hint: 'admin.branding.discoverCardHint',
    label: 'admin.branding.discoverCardImage',
    size: 'admin.branding.discoverCardImageSize',
  },
} as const;

interface Props {
  form: BrandingFormState;
  setForm: (next: BrandingFormState) => void;
  /** Which Home card's picture: "Host your own pod" (default) or "Discover pods near you". */
  card?: keyof typeof CARDS;
}

/**
 * Branding → the picture on a Home card (mWeb and the member app): the "Host
 * your own pod" card's photo, or the map behind "Discover pods near you".
 * Raster only: the upload pipeline refuses SVG. Blank shows the card without
 * a picture.
 */
export default function HostCardSection({ form, setForm, card = 'host' }: Readonly<Props>) {
  const { t } = useTranslation();
  const { field, hint, label, size } = CARDS[card];
  return (
    <Stack spacing={1.5}>
      <Typography variant="caption" sx={{ color: 'text.secondary' }}>
        {t(hint)}
      </Typography>
      <MediaPickerField
        label={t(label)}
        value={form[field]}
        onChange={(url) => setForm({ ...form, [field]: url })}
        folder="/branding/home"
        accept="image/png,image/webp,image/jpeg"
        helperText={t(size)}
      />
    </Stack>
  );
}
