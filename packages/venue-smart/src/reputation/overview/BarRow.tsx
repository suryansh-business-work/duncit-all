import { LinearProgress, Stack, Typography } from '@mui/material';

interface Props {
  label: string;
  value: number;
  /** The longest bar's value: every bar is drawn against it. */
  max: number;
  /** What the bar stands for, in words, beside it and for screen readers. */
  caption: string;
  testId: string;
}

/** One named bar with its figure, drawn against the longest of its group. */
export default function BarRow({ label, value, max, caption, testId }: Readonly<Props>) {
  // Whole percents: a screen reader reads the bar aloud, and 33.33333333333333 is not a number anyone says.
  const percent = max > 0 ? Math.round(Math.min(100, (value / max) * 100)) : 0;
  return (
    <Stack spacing={0.5} data-testid={testId}>
      <Stack direction="row" sx={{ justifyContent: 'space-between', gap: 1 }}>
        <Typography variant="body2">{label}</Typography>
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>
          {caption}
        </Typography>
      </Stack>
      <LinearProgress variant="determinate" value={percent} aria-label={label} aria-valuetext={caption} />
    </Stack>
  );
}
