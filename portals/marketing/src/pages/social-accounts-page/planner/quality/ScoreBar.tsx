import { Box, LinearProgress, Stack, Typography } from '@mui/material';

interface Props {
  name: string;
  /** The score as it reads: "7/10". */
  value: string;
  /** 0 to 100, how far the bar goes. */
  percent: number;
  /** Below this the bar says it needs work. */
  minScore: number;
  note?: string;
}

/** A named score: the number beside its name, and a bar under both coloured by whether it reaches the target. */
export default function ScoreBar({ name, value, percent, minScore, note }: Readonly<Props>) {
  return (
    <Box>
      <Stack direction="row" spacing={1} sx={{ justifyContent: 'space-between' }}>
        <Typography variant="subtitle2" component="p">
          {name}
        </Typography>
        <Typography variant="subtitle2" component="p" sx={{ flexShrink: 0 }}>
          {value}
        </Typography>
      </Stack>
      <LinearProgress variant="determinate" value={percent} color={percent >= minScore ? 'success' : 'warning'} aria-label={name} sx={{ borderRadius: 1, my: 0.5 }} />
      {note && (
        <Typography variant="caption" sx={{ color: 'text.secondary' }}>
          {note}
        </Typography>
      )}
    </Box>
  );
}
