import { Box, Stack, Typography, alpha } from '@mui/material';
import CheckCircleRoundedIcon from '@mui/icons-material/CheckCircleRounded';
import { DuncitButton } from '@duncit/buttons';
import type { EarnTranslate } from '../labels';

interface Props {
  /** "Okay" — the surface sends the host back (mWeb: Host Studio; portal: Your Categories). */
  onDone: () => void;
  t: EarnTranslate;
}

/** Post-submit confirmation for a Host Request — mirrors the native success screen. */
export function HostApplySuccess({ onDone, t }: Readonly<Props>) {
  return (
    <Stack
      data-testid="host-request-success"
      role="status"
      spacing={2.5}
      sx={{
        alignItems: "center",
        textAlign: 'center',
        py: 2
      }}>
      <Box
        sx={{
          width: 72,
          height: 72,
          borderRadius: '50%',
          display: 'grid',
          placeItems: 'center',
          color: 'primary.main',
          bgcolor: (theme) => alpha(theme.palette.primary.main, 0.12),
        }}
      >
        <CheckCircleRoundedIcon sx={{ fontSize: 40 }} />
      </Box>
      <Typography data-testid="host-request-success-title" variant="h6" component="h1" sx={{
        fontWeight: 600
      }}>
        {t('mweb.hostApply.requestSubmittedTitle')}
      </Typography>
      <Typography
        variant="body2"
        sx={{
          color: "text.secondary",
          maxWidth: 440
        }}>
        {t('mweb.hostApply.requestSubmittedBody')}
      </Typography>
      <DuncitButton
        data-testid="host-request-done"
        variant="contained"
        size="large"
        onClick={onDone}
        sx={{ px: 4 }}
      >
        {t('mweb.surveyOnboarding.okay')}
      </DuncitButton>
    </Stack>
  );
}
