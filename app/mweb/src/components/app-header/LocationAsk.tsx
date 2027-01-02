import { alpha, Box, Dialog, Stack, Typography } from '@mui/material';
import LocationOnIcon from '@mui/icons-material/LocationOn';
import PlaceIcon from '@mui/icons-material/Place';
import { DuncitButton } from '@duncit/buttons';
import ErrorBoundary from '../ErrorBoundary';
import { useTranslation } from '../../i18n/useTranslation';

export interface LocationAskProps {
  open: boolean;
  /** The browser is being asked; the choice by hand stays open meanwhile. */
  locating: boolean;
  onAllow: () => void;
  onManual: () => void;
}

const PIN_SX = { position: 'absolute', color: 'primary.main', opacity: 0.55 } as const;

/** A pin on a soft circle with two smaller ones around it. Decoration only. */
function PinArt() {
  return (
    <Box
      aria-hidden
      sx={(theme) => ({
        position: 'relative',
        width: 200,
        height: 200,
        borderRadius: '50%',
        display: 'grid',
        placeItems: 'center',
        bgcolor: alpha(theme.palette.primary.main, 0.12),
      })}
    >
      <LocationOnIcon sx={{ fontSize: 88, color: 'primary.main' }} />
      <PlaceIcon sx={{ ...PIN_SX, fontSize: 40, top: 28, left: 26 }} />
      <PlaceIcon sx={{ ...PIN_SX, fontSize: 32, bottom: 36, right: 30 }} />
    </Box>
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
      aria-labelledby="location-ask-title"
      aria-describedby="location-ask-body"
    >
      <ErrorBoundary>
        <Stack
          data-testid="location-ask"
          sx={{ minHeight: '100%', width: '100%', maxWidth: 480, mx: 'auto', px: 2, py: 3 }}
        >
          <Stack spacing={2} sx={{ flex: 1, alignItems: 'center', justifyContent: 'center', textAlign: 'center' }}>
            <PinArt />
            <Typography id="location-ask-title" variant="h5" component="h1" sx={{ fontWeight: 800 }}>
              {t('mweb.locationAsk.title')}
            </Typography>
            <Typography id="location-ask-body" color="text.secondary">
              {t('mweb.locationAsk.body')}
            </Typography>
          </Stack>
          <Stack spacing={1}>
            <DuncitButton
              data-testid="location-ask-allow"
              variant="contained"
              size="large"
              fullWidth
              loading={locating}
              onClick={onAllow}
              sx={{ minHeight: 48 }}
            >
              {t('mweb.locationAsk.allow')}
            </DuncitButton>
            <DuncitButton
              data-testid="location-ask-manual"
              variant="text"
              fullWidth
              onClick={onManual}
              sx={{ minHeight: 44 }}
            >
              {t('mweb.locationAsk.manual')}
            </DuncitButton>
          </Stack>
        </Stack>
      </ErrorBoundary>
    </Dialog>
  );
}
