import { Alert, AlertTitle, Box, Stack, Typography } from '@mui/material';
import { radii } from '@duncit/auth-tokens';
import type { HostVenueView } from '@duncit/utils';
import { useTranslation } from '../../i18n/useTranslation';

const PHOTO_SX = { width: 112, height: 84, objectFit: 'cover', borderRadius: `${radii.xs}px` } as const;

interface Props {
  venue: Pick<HostVenueView, 'name' | 'image_urls'>;
  /** The warning alone, as checkout shows it before the member pays. */
  compact?: boolean;
}

/** Said wherever a member meets a pod at its host's own venue: Duncit has not
 * onboarded it. Native twin: details/ExternalVenueNotice. */
export default function ExternalVenueNotice({ venue, compact = false }: Readonly<Props>) {
  const { t } = useTranslation();
  const photos = compact ? [] : venue.image_urls;
  return (
    <Alert severity="warning" role="note" data-testid="external-venue-notice" sx={{ textAlign: 'left' }}>
      <AlertTitle>{t('mweb.hostVenue.title')}</AlertTitle>
      {t('mweb.hostVenue.body')}
      {photos.length > 0 && (
        <Box sx={{ mt: 1 }}>
          <Typography variant="caption" sx={{ display: 'block', mb: 0.5 }}>
            {t('mweb.hostVenue.photos')}
          </Typography>
          <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap' }}>
            {photos.map((url) => (
              <Box key={url} component="img" src={url} alt={t('mweb.hostVenue.photoAlt', { vars: { name: venue.name } })} sx={PHOTO_SX} />
            ))}
          </Stack>
        </Box>
      )}
    </Alert>
  );
}
