import { Box, Card, CardContent, LinearProgress, Stack, Typography } from '@mui/material';
import { useTheme } from '@mui/material/styles';
import { useTranslation } from '@duncit/shell';
import type { DashboardSlice } from './queries';

interface Props {
  title: string;
  hint: string;
  slices: DashboardSlice[];
  /** The slice's name as a reader sees it (a pod type, a mode, an activity). */
  labelOf: (slice: DashboardSlice) => string;
  emptyText: string;
  testId: string;
}

/**
 * How the window's pods split — one bar per slice, longest first, each against
 * the biggest so the eye compares lengths, with the count and seats in words so
 * nothing rests on the bar alone (WCAG 1.4.1). Bars, not a pie: slices of a few
 * pods each read far better as lengths than as wedges.
 */
export default function PodSliceCard({ title, hint, slices, labelOf, emptyText, testId }: Readonly<Props>) {
  const { t } = useTranslation();
  const theme = useTheme();
  const max = Math.max(1, ...slices.map((slice) => slice.count));
  return (
    <Card variant="outlined" sx={{ borderRadius: 3, height: '100%' }} data-testid={testId}>
      <CardContent>
        <Typography variant="subtitle1" sx={{ fontWeight: 900 }}>
          {title}
        </Typography>
        <Typography variant="caption" sx={{ color: 'text.secondary' }}>
          {hint}
        </Typography>
        <Stack spacing={1.5} sx={{ mt: 2 }}>
          {slices.length === 0 && (
            <Typography variant="body2" sx={{ color: 'text.secondary' }}>
              {emptyText}
            </Typography>
          )}
          {slices.map((slice) => {
            const label = labelOf(slice);
            return (
              <Box key={slice.key} data-testid={`${testId}-${slice.key}`}>
                <Stack direction="row" spacing={1} sx={{ justifyContent: 'space-between', alignItems: 'baseline' }}>
                  <Typography variant="body2" noWrap sx={{ fontWeight: 600, minWidth: 0 }}>
                    {label}
                  </Typography>
                  <Typography variant="caption" sx={{ color: 'text.secondary', flexShrink: 0 }}>
                    {t('admin.podsDashboard.slicePods', { vars: { count: slice.count, seats: slice.seats } })}
                  </Typography>
                </Stack>
                <LinearProgress
                  variant="determinate"
                  value={(slice.count / max) * 100}
                  aria-label={label}
                  sx={{
                    mt: 0.5,
                    height: 8,
                    borderRadius: 1,
                    bgcolor: theme.palette.action.hover,
                    '& .MuiLinearProgress-bar': { borderRadius: 1, bgcolor: theme.palette.secondary.main },
                  }}
                />
              </Box>
            );
          })}
        </Stack>
      </CardContent>
    </Card>
  );
}
