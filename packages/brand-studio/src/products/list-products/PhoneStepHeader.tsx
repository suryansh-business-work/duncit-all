import { LinearProgress, Stack, Typography } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';

/** The app layout's step title, position and progress bar. Native twin: ListingForm's header. */
export default function PhoneStepHeader({ steps, active }: Readonly<{ steps: readonly string[]; active: number }>) {
  const { t } = useTranslation();
  const label = String(steps[active]);
  return (
    <Stack spacing={1}>
      <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center', justifyContent: 'space-between' }}>
        <Typography variant="h6" component="h2" sx={{ fontWeight: 700 }}>
          {active + 1}. {label}
        </Typography>
        <Typography variant="body2" sx={{ color: 'text.secondary', whiteSpace: 'nowrap' }}>
          {t('mweb.createPod.stepCounter', { vars: { step: active + 1, total: steps.length } })}
        </Typography>
      </Stack>
      <LinearProgress
        variant="determinate"
        value={((active + 1) / steps.length) * 100}
        aria-label={label}
        sx={{ height: 6, borderRadius: 999 }}
      />
    </Stack>
  );
}
