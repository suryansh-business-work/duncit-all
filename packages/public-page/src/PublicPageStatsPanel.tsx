import {
  Box,
  Card,
  CardContent,
  List,
  ListItem,
  ListItemText,
  MenuItem,
  Stack,
  TextField,
  Typography,
  Chip,
  useMediaQuery,
  useTheme,
} from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import { StatCard } from '@duncit/ui';
import {
  PUBLIC_PAGE_RANGES,
  publicPageTiles,
  type PublicPageBreakdown,
  type PublicPageInsights,
} from '@duncit/utils';

interface Props {
  insights: PublicPageInsights;
  days: number;
  onDaysChange: (days: number) => void;
}

const TOP_ROWS = 5;

function BreakdownList({
  title,
  rows,
  testId,
}: Readonly<{ title: string; rows: PublicPageBreakdown[]; testId: string }>) {
  if (rows.length === 0) return null;
  return (
    <Card variant="outlined" data-testid={testId} sx={{ flex: 1, minWidth: 0 }}>
      <CardContent>
        <Typography variant="subtitle1" component="h4" sx={{ fontWeight: 700 }}>
          {title}
        </Typography>
        <List dense disablePadding>
          {rows.slice(0, TOP_ROWS).map((row) => (
            <ListItem key={row.label} disableGutters data-testid={`${testId}-${row.label}`}>
              <ListItemText primary={row.label} sx={{ color: 'text.secondary' }} />
              <Typography variant="body2" sx={{ fontWeight: 700 }}>
                {row.count}
              </Typography>
            </ListItem>
          ))}
        </List>
      </CardContent>
    </Card>
  );
}

/** Who opened the page and how far they got, for the period the owner picks. */
export function PublicPageStatsPanel({ insights, days, onDaysChange }: Readonly<Props>) {
  const { t } = useTranslation();
  const theme = useTheme();
  const phone = useMediaQuery(theme.breakpoints.down('sm'), { noSsr: true });
  const tiles = publicPageTiles(insights);
  const noVisits = (insights.stats?.total_clicks ?? 0) === 0;

  return (
    <Stack spacing={2} data-testid="public-page-stats">
      {/* A phone shows the numbers on their own screen, which carries the title. */}
      {!phone && (
        <Stack
          direction="row"
          sx={{ alignItems: 'center', justifyContent: 'space-between', gap: 2 }}
        >
          <Typography variant="subtitle1" component="h3" sx={{ fontWeight: 700 }}>
            {t('publicPage.stats.title')}
          </Typography>
          <TextField
            select
            size="small"
            label={t('publicPage.stats.range')}
            value={days}
            onChange={(event) => onDaysChange(Number(event.target.value))}
            slotProps={{ htmlInput: { 'data-testid': 'public-page-range' } }}
            sx={{ minWidth: 160 }}
          >
            {PUBLIC_PAGE_RANGES.map((range) => (
              <MenuItem key={range.days} value={range.days}>
                {t(range.labelKey)}
              </MenuItem>
            ))}
          </TextField>
        </Stack>
      )}
      {phone && (
        <Stack
          direction="row"
          useFlexGap
          role="group"
          aria-label={t('publicPage.stats.range')}
          sx={{ flexWrap: 'wrap', gap: 1 }}
          data-testid="public-page-range-chips"
        >
          {PUBLIC_PAGE_RANGES.map((range) => (
            <Chip
              key={range.days}
              label={t(range.labelKey)}
              clickable
              color={range.days === days ? 'primary' : 'default'}
              variant={range.days === days ? 'filled' : 'outlined'}
              aria-pressed={range.days === days}
              onClick={() => onDaysChange(range.days)}
              data-testid={`public-page-range-${range.days}`}
            />
          ))}
        </Stack>
      )}
      <Box
        sx={{
          display: 'grid',
          gap: 1.5,
          gridTemplateColumns: {
            xs: 'repeat(2, minmax(0, 1fr))',
            sm: 'repeat(3, minmax(0, 1fr))',
          },
        }}
      >
        {tiles.map((tile) => (
          <StatCard
            key={tile.key}
            label={t(tile.labelKey)}
            value={tile.value}
            valueVariant="h6"
            cardVariant="outlined"
            testId={`public-page-stat-${tile.key}`}
          />
        ))}
      </Box>
      {noVisits ? (
        <Typography variant="body2" color="text.secondary" data-testid="public-page-stats-empty">
          {t('publicPage.stats.empty')}
        </Typography>
      ) : (
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
          <BreakdownList
            title={t('publicPage.stats.topSources')}
            rows={insights.stats?.platforms ?? []}
            testId="public-page-sources"
          />
          <BreakdownList
            title={t('publicPage.stats.topCities')}
            rows={insights.stats?.cities ?? []}
            testId="public-page-cities"
          />
        </Stack>
      )}
    </Stack>
  );
}
