import { useState } from 'react';
import { Stack, Typography } from '@mui/material';
import AiMonitorChip from './AiMonitorChip';
import PodGuidelinesDialog from './PodGuidelinesDialog';
import StepProgress from './StepProgress';

interface Props {
  /** The step's place among the steps this pod walks (0-based). */
  step: number;
  title: string;
  /** One line under the title saying what the step asks. */
  subtitle?: string;
  /** Opens an earlier step from the track. */
  onJump: (target: number) => void;
}

/** Per-step hero: the step track (StepProgress — named segments, done steps a
 * tap back), then the step title with the "AI monitoring" chip (opens the
 * guidelines dialog) and the line under it. Native twin: StepHeader. */
export default function StepHero({ step, title, subtitle, onJump }: Readonly<Props>) {
  const [guideOpen, setGuideOpen] = useState(false);
  return (
    <Stack data-testid="create-pod-step-hero" spacing={1.5}>
      <StepProgress step={step} onJump={onJump} />
      <Stack direction="row" spacing={1} sx={{ alignItems: 'center', justifyContent: 'space-between' }}>
        <Typography component="h2" sx={{ fontSize: '1.25rem', fontWeight: 600, lineHeight: 1.2, minWidth: 0 }}>
          {title}
        </Typography>
        <AiMonitorChip onClick={() => setGuideOpen(true)} />
      </Stack>
      {subtitle && (
        <Typography data-testid="create-pod-step-subtitle" variant="body2" sx={{ color: 'text.secondary', mt: -0.5 }}>
          {subtitle}
        </Typography>
      )}
      <PodGuidelinesDialog open={guideOpen} onClose={() => setGuideOpen(false)} />
    </Stack>
  );
}
