import { Box, LinearProgress, Stack, Typography } from '@mui/material';
import { fill, type BookingCopy, type Step } from '@duncit/earn-meeting';

interface Props {
  steps: readonly Step[];
  current: number;
  copy: BookingCopy;
}

/** The label each counted step carries on the bar. */
function labelOf(step: Step, copy: BookingCopy): string {
  const labels: Partial<Record<Step, string>> = {
    category: copy.stepCategory,
    survey: copy.stepSurvey,
    slot: copy.stepSlot,
    details: copy.stepDetails,
  };
  return labels[step] ?? copy.stepVerify;
}

/** Where the visitor is: "Step 2 of 4" and the step's name in words, and a filling bar for everyone. */
export function Progress({ steps, current, copy }: Readonly<Props>) {
  const total = steps.length;
  const position = Math.min(current + 1, total);
  return (
    <Box>
      <Stack direction="row" spacing={1} aria-live="polite" sx={{ alignItems: 'baseline', flexWrap: 'wrap' }}>
        <Typography variant="overline" sx={{ color: 'primary.main', fontWeight: 800 }}>
          {fill(copy.progress, { current: position, total })}
        </Typography>
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>
          {labelOf(steps[position - 1], copy)}
        </Typography>
      </Stack>
      <Stack direction="row" spacing={1} aria-hidden sx={{ mt: 1 }}>
        {steps.map((step, index) => (
          <LinearProgress key={step} variant="determinate" value={index <= current ? 100 : 0} sx={{ flex: 1, borderRadius: 1 }} />
        ))}
      </Stack>
    </Box>
  );
}
