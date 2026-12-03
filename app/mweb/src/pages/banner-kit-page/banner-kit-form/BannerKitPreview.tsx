import { useWatch } from 'react-hook-form';
import { Avatar, Box, Stack, Typography } from '@mui/material';
import { useTranslation } from '../../../i18n/useTranslation';
import { normalizeInstagramHandle, previewBackground, type BannerKitControl, type BannerKitEntity } from './banner-kit.types';

interface Props {
  entity: BannerKitEntity;
  /** The venue's or the host's name. */
  name: string;
  control: BannerKitControl;
}

/** A panel on the slide: the theme's surface, so the words read on any colour the partner picks. */
const PANEL_SX = { bgcolor: 'background.paper', color: 'text.primary', borderRadius: 1.5, p: 1 } as const;

/**
 * A rough, static look at the kit's slide in the carousel — "The venue" or
 * "Meet your host" — drawn as the partner types (the native BannerKitPreview's
 * layout). It is not the banner engine's render, which is made with the banners.
 */
export default function BannerKitPreview({ entity, name, control }: Readonly<Props>) {
  const { t } = useTranslation();
  const [logoUrl, instagram, photos, tagline, brandColor] = useWatch({
    control,
    name: ['logo_url', 'instagram_handle', 'photos', 'tagline', 'brand_color'],
  });
  const photo = photos[0]?.url;
  const handle = normalizeInstagramHandle(instagram);

  return (
    <Stack spacing={1} data-testid="banner-kit-preview">
      <Typography variant="subtitle2" component="h3">
        {t('shell.bannerKit.preview')}
      </Typography>
      <Stack
        aria-hidden
        data-testid="banner-kit-preview-slide"
        data-fill={previewBackground(brandColor)}
        spacing={1.25}
        sx={{ bgcolor: previewBackground(brandColor), aspectRatio: '4 / 5', p: 1.75, borderRadius: 2, overflow: 'hidden', maxWidth: 360 }}
      >
        <Stack direction="row" spacing={1} sx={{ ...PANEL_SX, alignItems: 'center' }}>
          {logoUrl && (
            <Avatar src={logoUrl} variant={entity === 'VENUE' ? 'rounded' : 'circular'} data-testid="banner-kit-preview-logo" />
          )}
          <Box sx={{ minWidth: 0 }}>
            <Typography variant="caption" sx={{ color: 'text.secondary' }}>
              {t(entity === 'VENUE' ? 'shell.bannerKit.previewVenue' : 'shell.bannerKit.previewHost')}
            </Typography>
            <Typography variant="subtitle2" noWrap sx={{ fontWeight: 700 }}>
              {name}
            </Typography>
          </Box>
        </Stack>
        <Box
          data-testid="banner-kit-preview-photo"
          data-photo={photo ?? ''}
          sx={{ flex: 1, borderRadius: 1.5, bgcolor: 'action.hover', backgroundImage: photo ? `url("${photo}")` : 'none', backgroundSize: 'cover' }}
        />
        {(tagline || handle) && (
          <Box sx={PANEL_SX}>
            {tagline && (
              <Typography variant="body2" sx={{ fontWeight: 700 }}>
                {tagline}
              </Typography>
            )}
            {handle && (
              <Typography variant="caption" sx={{ color: 'text.secondary' }} data-testid="banner-kit-preview-handle">
                @{handle}
              </Typography>
            )}
          </Box>
        )}
      </Stack>
      <Typography variant="caption" sx={{ color: 'text.secondary' }}>
        {t('shell.bannerKit.previewHint')}
      </Typography>
    </Stack>
  );
}
