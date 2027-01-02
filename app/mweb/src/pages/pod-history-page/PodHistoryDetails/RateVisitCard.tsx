import { Link as RouterLink } from 'react-router';
import { Box, IconButton, Stack, Typography } from '@mui/material';
import StarBorderIcon from '@mui/icons-material/StarBorder';
import { radii, spacing } from '@duncit/auth-tokens';
import { useTranslation } from '../../../i18n/useTranslation';
import { SURFACE_SX } from '../../../theme';

const STARS = [1, 2, 3, 4, 5];

/** After a pod: five stars that open its feedback form, where the rating is
 * given and saved. Native twin: RateVisitCard. */
export default function RateVisitCard({ to }: Readonly<{ to: string }>) {
  const { t } = useTranslation();
  return (
    <Box
      data-testid="ph-rate"
      sx={{
        ...SURFACE_SX,
        borderRadius: `${radii.xl}px`,
        p: `${spacing.card}px`,
        textAlign: 'center',
      }}
    >
      <Typography component="h2" sx={{ fontSize: 16, fontWeight: 700 }}>
        {t('mweb.podHistory.howWasIt')}
      </Typography>
      <Typography sx={{ fontSize: 14, color: 'text.secondary', mt: `${spacing.xs}px` }}>
        {t('mweb.podHistory.howWasItBody')}
      </Typography>
      <Stack
        direction="row"
        sx={{
          justifyContent: 'center',
          mt: `${spacing.xs}px`,
          color: 'primary.main',
        }}
      >
        {STARS.map((star) => (
          <IconButton
            key={star}
            component={RouterLink}
            to={to}
            color="inherit"
            aria-label={t('mweb.podHistory.rateStar', {
              vars: { count: star },
            })}
            sx={{ width: 48, height: 48 }}
          >
            <StarBorderIcon sx={{ fontSize: 38 }} />
          </IconButton>
        ))}
      </Stack>
    </Box>
  );
}
