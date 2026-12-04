import { Box, Stack, Typography, alpha, keyframes } from '@mui/material';
import LocationOnRoundedIcon from '@mui/icons-material/LocationOnRounded';
import FeatureCard from '../../components/ui-standard/FeatureCard';
import PillCta from '../../components/ui-standard/PillCta';
import { useTranslation } from '../../i18n/useTranslation';
import { useDiscoverCardImage } from './useBrandingImage';

const pulse = keyframes`
  from { transform: translate(-50%, -50%) scale(0.6); opacity: 0.5; }
  to { transform: translate(-50%, -50%) scale(1.25); opacity: 0; }
`;

/** Three rings out from the pin, as the radar on the Discover page draws them. */
const RINGS = [64, 112, 160];
const MIN_HEIGHT = 124;

/**
 * The card's art: Admin › Branding's map picture when one is set, then, from
 * theme colours only, rings in the accent around a pin, one ring pulsing — the
 * pin reads as "you are here" on the map. The card's own fade melts it all into
 * the surface from the left, so the words always sit on the card colour.
 */
function RadarArt({ map }: Readonly<{ map?: string }>) {
  return (
    <Box sx={{ position: 'absolute', inset: 0 }}>
      {map && (
        <Box
          component="img"
          src={map}
          alt=""
          data-testid="discover-nearby-card-map"
          sx={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }}
        />
      )}
      {RINGS.map((size) => (
        <Box
          key={size}
          sx={(theme) => ({
            position: 'absolute',
            top: '50%',
            left: '58%',
            width: size,
            height: size,
            transform: 'translate(-50%, -50%)',
            borderRadius: '50%',
            border: `1px solid ${alpha(theme.palette.primary.main, 0.35)}`,
            bgcolor: alpha(theme.palette.primary.main, 0.06),
          })}
        />
      ))}
      <Box
        data-testid="discover-nearby-card-pulse"
        sx={(theme) => ({
          position: 'absolute',
          top: '50%',
          left: '58%',
          width: RINGS[1],
          height: RINGS[1],
          borderRadius: '50%',
          bgcolor: alpha(theme.palette.primary.main, 0.3),
          animation: `${pulse} 2.6s ease-out infinite`,
          '@media (prefers-reduced-motion: reduce)': { animation: 'none', opacity: 0 },
        })}
      />
      <LocationOnRoundedIcon
        sx={{ position: 'absolute', top: '50%', left: '58%', transform: 'translate(-50%, -70%)', fontSize: 40, color: 'accent.main' }}
      />
    </Box>
  );
}

interface Props {
  onOpen: () => void;
  /** "Gomti Nagar, Lucknow" — the header's area and city; the line hides without one. */
  placeLabel?: string;
}

/**
 * Home's way into Discover pods near you, as the design standard's feature
 * card: the title, the area the map will open on, "See on Map", and the radar
 * art on the right (over the admin's map picture, when set). Native twin:
 * DiscoverNearbyCard.
 */
export default function DiscoverNearbyCard({ onOpen, placeLabel }: Readonly<Props>) {
  const { t } = useTranslation();
  const map = useDiscoverCardImage();
  return (
    <FeatureCard testId="discover-nearby-card" media={<RadarArt map={map} />} minHeight={MIN_HEIGHT}>
      <Typography component="h2" sx={{ fontSize: '1.125rem', fontWeight: 700, letterSpacing: '-0.01em', lineHeight: 1.2 }}>
        {t('discoverNearby.entryTitle')}
      </Typography>
      {placeLabel && (
        <Stack direction="row" sx={{ alignItems: 'center', gap: 0.5, color: 'text.secondary', minWidth: 0 }}>
          <LocationOnRoundedIcon aria-hidden sx={{ fontSize: 16 }} />
          <Typography data-testid="discover-nearby-card-place" variant="body2" noWrap>
            {placeLabel}
          </Typography>
        </Stack>
      )}
      <Box sx={{ mt: 1 }}>
        <PillCta testId="discover-nearby-card-open" tone="ink" label={t('discoverNearby.seeOnMap')} onClick={onOpen} />
      </Box>
    </FeatureCard>
  );
}
