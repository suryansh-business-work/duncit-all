import { Box, Stack, Typography } from '@mui/material';
import { crmLeadsDashBarWidth, crmLeadsDashLargest } from '@duncit/utils';
import NoData from './NoData';

export interface BarRow {
  key: string;
  label: string;
  count: number;
  colour: string;
  /** Shown instead of the bare count (a share). */
  caption?: string;
}

interface Props {
  rows: readonly BarRow[];
  testId: string;
  emptyText?: string;
  /** What a full bar stands for (every lead, for shares); left out, the largest row. */
  scale?: number;
}

/**
 * A horizontal bar per row, as wide as its share of the largest, with its
 * name and count written beside it — readable without the bars, so a screen
 * reader hears the same list a sighted reader sees.
 */
export default function SliceBars({ rows, testId, emptyText, scale }: Readonly<Props>) {
  const largest = scale ?? crmLeadsDashLargest(rows);
  if (crmLeadsDashLargest(rows) === 0) return <NoData text={emptyText} />;
  return (
    <Stack component="ul" spacing={1} sx={{ listStyle: 'none', m: 0, p: 0 }} data-testid={testId}>
      {rows.map((row) => (
        <Box component="li" key={row.key} data-testid={`${testId}-${row.key}`}>
          <Stack direction="row" sx={{ justifyContent: 'space-between', gap: 1 }}>
            <Typography variant="body2" noWrap sx={{ minWidth: 0 }}>
              {row.label}
            </Typography>
            <Typography variant="body2" sx={{ fontWeight: 700, flexShrink: 0 }}>
              {row.caption ?? row.count.toLocaleString()}
            </Typography>
          </Stack>
          <Box aria-hidden sx={{ height: 8, borderRadius: 1, bgcolor: 'action.hover', overflow: 'hidden' }}>
            <Box sx={{ height: '100%', width: `${crmLeadsDashBarWidth(row.count, largest)}%`, bgcolor: row.colour, borderRadius: 1 }} />
          </Box>
        </Box>
      ))}
    </Stack>
  );
}
