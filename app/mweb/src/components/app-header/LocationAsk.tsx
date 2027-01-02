import { Box, Dialog, Stack, Typography, useTheme } from '@mui/material';
import { radii, spacing } from '@duncit/auth-tokens';
import { DuncitButton } from '@duncit/buttons';
import { LOCATION_ART_RATIO, locationAskArt } from '@duncit/utils';
import ErrorBoundary from '../ErrorBoundary';
import { useTranslation } from '../../i18n/useTranslation';

export interface LocationAskProps {
  open: boolean;
  /** The browser is being asked; the choice by hand stays open meanwhile. */
  locating: boolean;
  onAllow: () => void;
  onManual: () => void;
}

const BUTTON_SX = { minHeight: 56, borderRadius: `${radii.pill}px`, fontSize: 16, fontWeight: 700 } as const;

/** The little map with its pins. Decoration only. */
function MapArt() {
  const { palette } = useTheme();
  return (
    <Box
      component="img"
      alt=""
      data-testid="location-ask-art"
      src={`data:image/svg+xml,${encodeURIComponent(locationAskArt(palette.mode))}`}
      sx={{ width: '100%', maxWidth: 340, maxHeight: '40vh', aspectRatio: String(LOCATION_ART_RATIO), flexShrink: 1 }}
    />
  );
}

/**
 * Right after a login or a signup with no saved city: the whole screen asks for
 * the location, before the browser's own prompt. Escape is the same as choosing
 * by hand. Native twin: components/SignInLocation/LocationAsk.
 */
export default function LocationAsk({ open, locating, onAllow, onManual }: Readonly<LocationAskProps>) {
  const { t } = useTranslation();
  return (
    <Dialog
      fullScreen
      open={open}
      onClose={onManual}
      slotProps={{ paper: { sx: { bgcolor: 'background.default', backgroundImage: 'none' } } }}
      aria-labelledby="location-ask-title"
      aria-describedby="location-ask-body"
    >
      <ErrorBoundary>
        <Stack
          data-testid="location-ask"
          sx={{ minHeight: '100%', width: '100%', maxWidth: 480, mx: 'auto', px: `${spacing.screen}px`, pt: `${spacing.xl}px`, pb: `${spacing.xxl}px` }}
        >
          <Stack sx={{ flex: 1, alignItems: 'center', textAlign: 'center' }}>
            <Stack sx={{ width: '100%', alignItems: 'center', mt: 'min(70px, 8vh)', mb: `${spacing.xl}px` }}>
              <MapArt />
            </Stack>
            <Typography id="location-ask-title" component="h1" sx={{ fontSize: 27, lineHeight: '35px', fontWeight: 700 }}>
              {t('mweb.locationAsk.title')}
            </Typography>
            <Typography id="location-ask-body" color="text.secondary" sx={{ fontSize: 16, lineHeight: '24px', mt: `${spacing.md}px` }}>
              {t('mweb.locationAsk.body')}
            </Typography>
          </Stack>
          <Stack sx={{ gap: `${spacing.sm}px`, pt: `${spacing.lg}px` }}>
            <DuncitButton
              data-testid="location-ask-allow"
              variant="contained"
              size="large"
              fullWidth
              loading={locating}
              onClick={onAllow}
              sx={BUTTON_SX}
            >
              {t('mweb.locationAsk.allow')}
            </DuncitButton>
            <DuncitButton
              data-testid="location-ask-manual"
              variant="text"
              fullWidth
              onClick={onManual}
              sx={{ ...BUTTON_SX, color: 'text.primary' }}
            >
              {t('mweb.locationAsk.manual')}
            </DuncitButton>
          </Stack>
        </Stack>
      </ErrorBoundary>
    </Dialog>
  );
}
