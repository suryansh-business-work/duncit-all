import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import RadioButtonUncheckedIcon from '@mui/icons-material/RadioButtonUnchecked';
import { autoPodTicks, type AutoPodRole, type AutoPodRow, type AutoPodLabels } from '@duncit/utils';

export interface AutoPodTicksProps {
  row: Pick<AutoPodRow, 'venue_claim' | 'host_claim' | 'club_claim' | 'pod_mode'>;
  labels: AutoPodLabels;
}

/**
 * The enrolments an Auto Pod needs, listed in order: Venue Enroll, Host Enroll,
 * Club Admin Enroll (a virtual offer has no venue tick), each with whether that
 * partner has enrolled yet.
 */
export function AutoPodTicks({ row, labels }: Readonly<AutoPodTicksProps>) {
  return (
    <Stack spacing={1} data-testid="auto-pod-ticks">
      {autoPodTicks(row).map((tick) => (
        <Stack key={tick.role} direction="row" spacing={1} data-testid={`auto-pod-tick-${tick.role}`} sx={{ alignItems: 'center' }}>
          {tick.done ? (
            <CheckCircleIcon fontSize="small" color="success" />
          ) : (
            <RadioButtonUncheckedIcon fontSize="small" color="disabled" />
          )}
          <Typography variant="body2" sx={{ flex: 1 }}>
            {labels.tick(tick.role as AutoPodRole)}
          </Typography>
          <Typography variant="body2" sx={{ color: 'text.secondary' }}>
            {tick.done ? labels.tickDone : labels.tickPending}
          </Typography>
        </Stack>
      ))}
    </Stack>
  );
}
