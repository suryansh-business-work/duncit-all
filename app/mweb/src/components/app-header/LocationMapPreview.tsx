import { Box, Stack, Typography } from '@mui/material';
import OpenInNewIcon from '@mui/icons-material/OpenInNew';
import { DuncitButton } from '@duncit/buttons';
import { locationMapQuery } from '../../utils/location-tree';
import { getGoogleMapsApiKey } from '../../config/runtimeConfig';
import { useTranslation } from '../../i18n/useTranslation';
import { radii } from '@duncit/auth-tokens';

interface Props {
  city?: string | null;
  zoneName?: string | null;
  pincode?: string | null;
  country?: string | null;
}

// Interactive Google Maps embed (pan/zoom) centred on the selected place.
// Renders nothing when the API key is missing or no city is chosen, so the
// dialog stays clean — same graceful behaviour as the pod-details map.
export default function LocationMapPreview({ city, zoneName, pincode, country }: Readonly<Props>) {
  const { t } = useTranslation();
  const apiKey = getGoogleMapsApiKey();
  const query = locationMapQuery(city, zoneName, pincode, country);
  if (!apiKey || !query) return null;

  const src =
    'https://www.google.com/maps/embed/v1/place?key=' +
    encodeURIComponent(apiKey) +
    '&q=' +
    encodeURIComponent(query) +
    '&zoom=12';
  const mapUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;

  return (
    <Box data-testid="location-map-preview">
      <Stack
        direction="row"
        sx={{
          alignItems: "center",
          justifyContent: "space-between",
          mb: 0.5
        }}>
        <Typography
          variant="overline"
          sx={{
            color: "text.secondary",
            fontWeight: 600,
            lineHeight: 1.4
          }}>
          Map
        </Typography>
        <DuncitButton
          data-testid="location-map-preview-open"
          href={mapUrl}
          target="_blank"
          rel="noreferrer"
          size="small"
          endIcon={<OpenInNewIcon fontSize="small" />}
          sx={{ minHeight: 32, px: 1.25 }}
        >
          Open in Maps
        </DuncitButton>
      </Stack>
      <Box
        data-testid="location-map"
        component="iframe"
        title={t('mweb.common.selectedLocationMap')}
        src={src}
        loading="lazy"
        referrerPolicy="no-referrer-when-downgrade"
        allowFullScreen
        sx={{
          width: '100%',
          height: 200,
          border: '1px solid var(--duncit-card-border)',
          borderRadius: `${radii.xs}px`,
          display: 'block',
          bgcolor: 'action.hover',
        }}
      />
    </Box>
  );
}
