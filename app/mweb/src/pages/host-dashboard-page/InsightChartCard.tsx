import { useId, useState, type ReactNode } from 'react';
import { Card, CardContent, Collapse, Stack, Typography } from '@mui/material';
import InsightsRoundedIcon from '@mui/icons-material/InsightsRounded';
import InfoOutlinedIcon from '@mui/icons-material/InfoOutlined';
import { DuncitIconButton } from '@duncit/buttons';
import type { InsightSummaryItem } from '@duncit/utils';
import { useTranslation } from '../../i18n/useTranslation';

interface Props {
  title: string;
  /** Accepted for existing callers, no longer drawn: the title says it. */
  subtitle?: string;
  /** What the chart measures, shown when the host taps the info button. */
  info?: string;
  /** Total / Average / Best chips drawn above the chart. */
  summary?: readonly InsightSummaryItem[];
  empty: boolean;
  action?: ReactNode;
  children: ReactNode;
  testId?: string;
}

/** The chips under a chart title: one small label over its value each. */
function SummaryRow({ items, testId }: Readonly<{ items: readonly InsightSummaryItem[]; testId: string }>) {
  return (
    <Stack data-testid={`${testId}-summary`} direction="row" spacing={1} sx={{ mb: 1.5 }}>
      {items.map((item) => (
        <Stack
          key={item.label}
          sx={{ flex: 1, minWidth: 0, px: 1.25, py: 1, borderRadius: 2, bgcolor: 'action.hover' }}
        >
          <Typography variant="caption" noWrap sx={{ color: 'text.secondary' }}>
            {item.label}
          </Typography>
          <Typography variant="body2" noWrap sx={{ fontWeight: 600 }}>
            {item.value}
          </Typography>
        </Stack>
      ))}
    </Stack>
  );
}

/** Section card for one insights chart — renders the chart, or a consistent
 * "No data available" empty state when there is nothing to plot. */
export default function InsightChartCard({
  title,
  info,
  summary,
  empty,
  action,
  children,
  testId = 'insight-card',
}: Readonly<Props>) {
  const { t } = useTranslation();
  const [infoOpen, setInfoOpen] = useState(false);
  const infoId = useId();
  return (
    <Card data-testid={testId}>
      <CardContent sx={{ p: 2, '&:last-child': { pb: 2 } }}>
        <Stack direction="row" spacing={1} sx={{ alignItems: 'center', mb: 1, minHeight: 36 }}>
          <Typography data-testid={`${testId}-title`} sx={{ flex: 1, minWidth: 0, fontSize: '1rem', fontWeight: 600 }}>
            {title}
          </Typography>
          {info ? (
            <DuncitIconButton
              data-testid={`${testId}-info`}
              aria-label={t('mweb.hostDashboard.insights.aboutChart')}
              aria-expanded={infoOpen}
              aria-controls={infoId}
              onClick={() => setInfoOpen((open) => !open)}
              sx={{ width: 36, height: 36, minHeight: 36 }}
            >
              <InfoOutlinedIcon fontSize="small" />
            </DuncitIconButton>
          ) : null}
          {action}
        </Stack>
        {info ? (
          <Collapse in={infoOpen} id={infoId}>
            <Typography data-testid={`${testId}-info-text`} variant="body2" sx={{ color: 'text.secondary', mb: 1.5 }}>
              {info}
            </Typography>
          </Collapse>
        ) : null}
        {empty ? (
          <Stack
            data-testid={`${testId}-empty`}
            spacing={1}
            sx={{ alignItems: 'center', justifyContent: 'center', py: 4 }}
          >
            <InsightsRoundedIcon sx={{ fontSize: 32, color: 'text.secondary' }} />
            <Typography variant="body2" sx={{ color: 'text.secondary', fontWeight: 500 }}>
              No data available
            </Typography>
          </Stack>
        ) : (
          <>
            {summary?.length ? <SummaryRow items={summary} testId={testId} /> : null}
            {children}
          </>
        )}
      </CardContent>
    </Card>
  );
}
