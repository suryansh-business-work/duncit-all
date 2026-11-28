import { Link as RouterLink } from 'react-router';
import { Box, Card, CardContent, Link, Stack, Typography } from '@mui/material';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import { useTranslation } from '@duncit/app-settings';

export interface WorkloadRow {
  /** Stable, and the row's test hook. */
  key: string;
  label: string;
  count: number;
  /** The page that lists exactly these. */
  to: string;
}

interface Props {
  title: string;
  /** What the counts cover — a window, or "right now". */
  subtitle: string;
  /** In the order the work flows, not by size — a stage with nothing in it still shows its 0. */
  rows: readonly WorkloadRow[];
  emptyText: string;
  testId: string;
}

/**
 * Counts that are each a queue somebody works: a bar per row as a share of the
 * biggest, so the shape reads at a glance, and every row a link to that queue.
 * The number is the row's text; the bar only repeats it, so it is hidden from
 * screen readers rather than announced twice.
 */
export default function WorkloadCard({ title, subtitle, rows, emptyText, testId }: Readonly<Props>) {
  const { locale } = useTranslation();
  const top = rows.reduce((max, row) => Math.max(max, row.count), 0);

  return (
    <Card variant="outlined" sx={{ height: '100%' }} data-testid={testId}>
      <CardContent>
        <Typography component="h2" variant="subtitle2" sx={{ fontWeight: 700 }}>
          {title}
        </Typography>
        <Typography variant="caption" sx={{ color: 'text.secondary' }}>
          {subtitle}
        </Typography>
        {top === 0 ? (
          <Typography variant="body2" sx={{ color: 'text.secondary', mt: 1.5 }}>
            {emptyText}
          </Typography>
        ) : (
          <Stack component="ul" spacing={0.5} sx={{ listStyle: 'none', p: 0, m: 0, mt: 1 }}>
            {rows.map((row) => (
              <Box component="li" key={row.key}>
                <Link
                  component={RouterLink}
                  to={row.to}
                  underline="none"
                  color="inherit"
                  data-testid={`${testId}-${row.key}`}
                  sx={{ display: 'block', px: 1, py: 0.75, borderRadius: 1, '&:hover': { bgcolor: 'action.hover' } }}
                >
                  <Stack direction="row" spacing={1} sx={{ justifyContent: 'space-between', alignItems: 'center' }}>
                    <Typography variant="body2" sx={{ overflowWrap: 'anywhere' }}>
                      {row.label}
                    </Typography>
                    <Stack direction="row" sx={{ alignItems: 'center' }}>
                      <Typography variant="body2" sx={{ fontWeight: 700 }}>
                        {row.count.toLocaleString(locale)}
                      </Typography>
                      <ChevronRightIcon fontSize="small" color="action" />
                    </Stack>
                  </Stack>
                  <Box aria-hidden sx={{ height: 6, borderRadius: 3, bgcolor: 'action.hover', mt: 0.5, overflow: 'hidden' }}>
                    <Box sx={{ height: '100%', width: `${(row.count / top) * 100}%`, bgcolor: 'primary.main', borderRadius: 3 }} />
                  </Box>
                </Link>
              </Box>
            ))}
          </Stack>
        )}
      </CardContent>
    </Card>
  );
}
