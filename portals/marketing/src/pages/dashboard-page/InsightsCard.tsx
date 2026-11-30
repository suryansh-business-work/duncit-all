import { Link as RouterLink } from 'react-router';
import { Box, Card, CardContent, Link, Stack, Typography } from '@mui/material';
import ErrorOutlineIcon from '@mui/icons-material/ErrorOutlineOutlined';
import WarningAmberIcon from '@mui/icons-material/WarningAmber';
import TrendingUpIcon from '@mui/icons-material/TrendingUp';
import InfoOutlinedIcon from '@mui/icons-material/InfoOutlined';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import { useTranslation } from '@duncit/app-settings';
import { labelOf, useFigures } from '../analytics-shared/format';
import { PLATFORM_LABEL } from '../social-accounts-page/copy';
import { INSIGHT_COPY, buildInsights, type InsightInput, type InsightSeverity } from './insights';

const SEVERITY_ICON: Readonly<Record<InsightSeverity, typeof ErrorOutlineIcon>> = {
  error: ErrorOutlineIcon,
  warning: WarningAmberIcon,
  success: TrendingUpIcon,
  info: InfoOutlinedIcon,
};

/** The icon's spoken name, so severity is never carried by colour alone. */
const SEVERITY_LABEL: Readonly<Record<InsightSeverity, string>> = {
  error: 'marketing.dashboard.insightSeverityError',
  warning: 'marketing.dashboard.insightSeverityWarning',
  success: 'marketing.dashboard.insightSeveritySuccess',
  info: 'marketing.dashboard.insightSeverityInfo',
};

const TITLE_ID = 'dashboard-insights-title';

type Props = Pick<InsightInput, 'board' | 'trend' | 'canApprove'>;

/** The ranked observations (insights.ts), each a link to where acting on it starts. */
export default function InsightsCard({ board, trend, canApprove }: Readonly<Props>) {
  const { t } = useTranslation();
  const figures = useFigures();
  const insights = buildInsights({ board, trend, canApprove, figures, networkLabel: (code) => labelOf(PLATFORM_LABEL, code, t) });

  return (
    <Card variant="outlined" sx={{ height: '100%' }} data-testid="dashboard-insights">
      <CardContent>
        <Typography id={TITLE_ID} component="h2" variant="subtitle2" sx={{ fontWeight: 700 }}>
          {t('marketing.dashboard.insightsTitle')}
        </Typography>
        <Typography variant="caption" sx={{ color: 'text.secondary' }}>
          {t('marketing.dashboard.insightsSubtitle')}
        </Typography>
        {insights.length === 0 ? (
          <Typography variant="body2" sx={{ color: 'text.secondary', mt: 1.5 }} data-testid="dashboard-insights-empty">
            {t('marketing.dashboard.insightsEmpty')}
          </Typography>
        ) : (
          <Stack component="ul" aria-labelledby={TITLE_ID} spacing={0.5} sx={{ listStyle: 'none', p: 0, m: 0, mt: 1 }}>
            {insights.map((insight) => {
              const Icon = SEVERITY_ICON[insight.severity];
              return (
                <Box component="li" key={insight.id}>
                  <Link
                    component={RouterLink}
                    to={insight.to}
                    underline="none"
                    color="inherit"
                    data-testid={`insight-${insight.id}`}
                    data-severity={insight.severity}
                    sx={{ display: 'flex', alignItems: 'center', gap: 1.5, px: 1, py: 1, borderRadius: 1, '&:hover': { bgcolor: 'action.hover' } }}
                  >
                    <Icon fontSize="small" color={insight.severity} titleAccess={t(SEVERITY_LABEL[insight.severity])} />
                    <Typography variant="body2" sx={{ flex: 1, minWidth: 0 }}>
                      {t(INSIGHT_COPY[insight.id], { count: insight.count, vars: insight.vars })}
                    </Typography>
                    <ChevronRightIcon fontSize="small" color="action" />
                  </Link>
                </Box>
              );
            })}
          </Stack>
        )}
      </CardContent>
    </Card>
  );
}
