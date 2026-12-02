import { Box, ButtonBase, Stack, Typography, alpha } from '@mui/material';
import RadarIcon from '@mui/icons-material/Radar';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import { useTranslation } from '../../i18n/useTranslation';

/**
 * Home's way into Discover pods near you: one compact row — the radar mark in
 * the accent, the title and what it does, a chevron. A single flat tint, no
 * gradient. Native twin: DiscoverNearbyCard.
 */
export default function DiscoverNearbyCard({ onOpen }: Readonly<{ onOpen: () => void }>) {
  const { t } = useTranslation();
  return (
    <ButtonBase
      onClick={onOpen}
      data-testid="discover-nearby-card"
      sx={(theme) => ({
        width: '100%',
        borderRadius: 2,
        border: `1px solid ${theme.palette.divider}`,
        bgcolor: alpha(theme.palette.primary.main, 0.08),
        textAlign: 'left',
        '&:focus-visible': { outline: `3px solid ${theme.palette.primary.main}`, outlineOffset: 2 },
      })}
    >
      <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center', width: '100%', px: 1.5, py: 1.25 }}>
        <Box
          aria-hidden
          sx={{
            width: 40,
            height: 40,
            borderRadius: '50%',
            display: 'grid',
            placeItems: 'center',
            bgcolor: 'primary.main',
            color: 'primary.contrastText',
            flexShrink: 0,
          }}
        >
          <RadarIcon />
        </Box>
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
            {t('discoverNearby.entryTitle')}
          </Typography>
          <Typography variant="caption" sx={{ color: 'text.secondary' }}>
            {t('discoverNearby.entryHint')}
          </Typography>
        </Box>
        <ChevronRightIcon aria-hidden sx={{ color: 'text.secondary' }} />
      </Stack>
    </ButtonBase>
  );
}
