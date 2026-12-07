import { Box, LinearProgress, Stack, Typography } from '@mui/material';

export interface CountItem {
  key: string;
  label: string;
  count: number;
}

interface Props {
  items: CountItem[];
  emptyText: string;
  /** Names the list for screen readers. */
  label: string;
}

/**
 * Counts as labelled bars, largest share full width. Plain text and a
 * progress bar per row, so every number is readable without a chart.
 */
export default function CountBars({ items, emptyText, label }: Readonly<Props>) {
  const total = items.reduce((sum, item) => sum + item.count, 0);
  if (total === 0) {
    return (
      <Typography variant="body2" sx={{ color: 'text.secondary' }}>
        {emptyText}
      </Typography>
    );
  }
  const top = Math.max(...items.map((item) => item.count));
  return (
    <Stack component="ul" spacing={1} aria-label={label} sx={{ listStyle: 'none', m: 0, p: 0 }}>
      {items.map((item) => {
        const share = Math.round((item.count / total) * 100);
        return (
          <Box component="li" key={item.key}>
            <Stack direction="row" sx={{ justifyContent: 'space-between', gap: 1 }}>
              <Typography variant="body2" noWrap title={item.label}>
                {item.label}
              </Typography>
              <Typography variant="body2" sx={{ color: 'text.secondary', flexShrink: 0 }}>
                {`${item.count} · ${share}%`}
              </Typography>
            </Stack>
            <LinearProgress variant="determinate" value={(item.count / top) * 100} aria-hidden sx={{ height: 6, borderRadius: 3 }} />
          </Box>
        );
      })}
    </Stack>
  );
}
