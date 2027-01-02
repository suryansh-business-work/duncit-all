import { useQuery } from '@apollo/client/react';
import { Box, Link, Stack, Typography } from '@mui/material';
import { radii } from '@duncit/auth-tokens';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '../../../../i18n/useTranslation';
import { SURFACE_SX } from '../../../../theme';
import { HOST_VENUE_PLACE } from './queries';
import { GOOGLE_MAPS_ATTRIBUTION } from '@duncit/utils';

const PHOTO_SX = { width: 112, height: 84, objectFit: 'cover', borderRadius: `${radii.xs}px`, display: 'block' } as const;

interface Props {
  placeId: string;
  sessionToken: string;
  onRemove: () => void;
}

/** The picked place as Google has it now: read live, never saved, each photo
 * with its author (Google's terms). Native twin: OwnVenuePlacePreview. */
export default function OwnVenuePlacePreview({ placeId, sessionToken, onRemove }: Readonly<Props>) {
  const { t } = useTranslation();
  const { data } = useQuery(HOST_VENUE_PLACE, { variables: { place_id: placeId, session_token: sessionToken } });
  const place = data?.hostVenuePlace;

  return (
    <Stack data-testid="own-venue-place" spacing={1} sx={{ ...SURFACE_SX, p: 1.5 }}>
      <Typography variant="body2" sx={{ fontWeight: 600 }}>
        {place?.name ?? t('mweb.createPod.ownVenue.linked')}
      </Typography>
      {place ? (
        <>
          <Typography variant="caption" sx={{ color: 'text.secondary' }}>
            {place.address}
          </Typography>
          <Stack direction="row" spacing={1} sx={{ overflowX: 'auto' }}>
            {place.photos.map((photo) => (
              <Box key={photo.url} sx={{ flexShrink: 0 }}>
                <Box component="img" src={photo.url} alt={place.name} sx={PHOTO_SX} />
                <Link href={photo.author_url ?? undefined} target="_blank" rel="noreferrer" variant="caption" underline="hover">
                  {photo.author_name}
                </Link>
              </Box>
            ))}
          </Stack>
          <Typography variant="caption" translate="no" sx={{ color: 'text.secondary' }}>
            {GOOGLE_MAPS_ATTRIBUTION}
          </Typography>
        </>
      ) : null}
      <Box>
        <DuncitButton data-testid="own-venue-place-remove" variant="text" size="small" onClick={onRemove}>
          {t('mweb.createPod.ownVenue.unlink')}
        </DuncitButton>
      </Box>
    </Stack>
  );
}
