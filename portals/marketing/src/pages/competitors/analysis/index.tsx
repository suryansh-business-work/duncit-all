import { useState } from 'react';
import { useMutation, useQuery } from '@apollo/client/react';
import { Alert, MenuItem, Skeleton, Stack, TextField, Typography } from '@mui/material';
import CompareArrowsIcon from '@mui/icons-material/CompareArrows';
import { DuncitButton } from '@duncit/buttons';
import { fireAndForget, logs } from '@duncit/logs';
import { EmptyState, SectionCard, type PortalTourStep } from '@duncit/ui';
import { useDateFormat, useTranslation } from '@duncit/app-settings';
import type { Translate } from '@duncit/shell';
import { useUserData } from '@duncit/user-context';
import { parseApiError } from '@duncit/utils';
import CompetitorsLayout from '../CompetitorsLayout';
import { canManageCompetitors } from '../paths';
import { COMPETITOR_BUSINESSES, COMPETITOR_COMPARISON, RUN_COMPETITOR_ANALYSIS } from '../queries';
import { useAction } from '../useAction';
import { useBusinesses } from '../useBusinesses';
import { usePolling } from '../usePolling';
import type { Analysis, Comparison } from '../types';
import AnalysisView from './AnalysisView';
import ScoreMatrix from './ScoreMatrix';

const tour = (t: Translate): PortalTourStep[] => [
  { anchor: 'competitors-business', title: t('marketing.competitors.tour.businessTitle'), body: t('marketing.competitors.tour.businessBody') },
  { anchor: 'competitors-matrix', title: t('marketing.competitors.tour.matrixTitle'), body: t('marketing.competitors.tour.matrixBody') },
];

interface HistoryProps {
  history: readonly Analysis[];
  shown: Analysis;
  onChoose: (id: string) => void;
}

/** Which comparison is shown: the newest, or an earlier one to see how things moved. */
function HistoryPicker({ history, shown, onChoose }: Readonly<HistoryProps>) {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat({ timeZoneAware: true });
  if (history.length < 2) return null;
  return (
    <TextField select size="small" label={t('marketing.competitors.analysis.history')} value={shown.id} onChange={(event) => onChoose(event.target.value)} sx={{ minWidth: 260, alignSelf: 'flex-start' }} data-testid="analysis-history">
      {history.map(({ id, created_at }) => (
        <MenuItem key={id} value={id}>
          {created_at ? formatDateTime(created_at) : id}
        </MenuItem>
      ))}
    </TextField>
  );
}

/** The AI's comparison, or that there is none yet. */
function ComparisonSection({ comparison }: Readonly<{ comparison: Comparison }>) {
  const { t } = useTranslation();
  const [chosen, setChosen] = useState('');
  const { history } = comparison;
  const shown = history.find(({ id }) => id === chosen) ?? history[0];
  if (!shown) return <EmptyState title={t('marketing.competitors.analysis.emptyTitle')} body={t('marketing.competitors.analysis.emptyBody')} data-testid="analysis-empty" />;
  return (
    <Stack spacing={2}>
      <HistoryPicker history={history} shown={shown} onChoose={setChosen} />
      <AnalysisView analysis={shown} names={comparison.subjects} />
    </Stack>
  );
}

/** What the last try or the next comparison says, above the scores. */
function StateLine({ comparison }: Readonly<{ comparison: Comparison }>) {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat({ timeZoneAware: true });
  const { business } = comparison;
  return (
    <Stack spacing={1} role="status" aria-live="polite">
      {business.comparing && <Alert severity="info">{t('marketing.competitors.analysis.running')}</Alert>}
      {!business.comparing && business.analysis_error && <Alert severity="warning">{t('marketing.competitors.analysis.failed', { vars: { reason: business.analysis_error } })}</Alert>}
      {business.next_analysis_at && (
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>
          {t('marketing.competitors.analysis.next', { vars: { time: formatDateTime(business.next_analysis_at) } })}
        </Typography>
      )}
    </Stack>
  );
}

/** Marketing › Competitors › Competitors vs Duncit: the scores side by side, and the AI's comparison with its evidence. */
export default function CompetitorsAnalysisPage() {
  const { t } = useTranslation();
  const { user } = useUserData();
  const state = useBusinesses();
  const { busy, run } = useAction();
  const businessId = state.business?.id;
  const { data, error, startPolling, stopPolling } = useQuery<{ competitorComparison: Comparison }>(COMPETITOR_COMPARISON, { variables: { business_id: businessId }, skip: !businessId, fetchPolicy: 'cache-and-network' });
  const [compare] = useMutation(RUN_COMPETITOR_ANALYSIS, { variables: { business_id: businessId }, refetchQueries: [COMPETITOR_BUSINESSES, COMPETITOR_COMPARISON] });
  const comparison = data?.competitorComparison;
  const comparing = comparison?.business.comparing === true;
  usePolling(comparing, startPolling, stopPolling);

  const compareNow = () => fireAndForget(run('compare', () => compare(), t('marketing.competitors.analysis.started')), logs.portal.marketing, 'competitors', 'compare');
  const canManage = canManageCompetitors(user?.roles);

  return (
    <CompetitorsLayout
      id="analysis"
      title={t('marketing.competitors.analysis.title')}
      subtitle={t('marketing.competitors.analysis.subtitle')}
      summary={t('marketing.competitors.analysis.introSummary')}
      steps={[t('marketing.competitors.analysis.introStep1'), t('marketing.competitors.analysis.introStep2'), t('marketing.competitors.analysis.introStep3')]}
      tour={tour(t)}
      state={state}
      ready={Boolean(comparison)}
      actions={
        canManage && (
          <DuncitButton size="small" variant="contained" startIcon={<CompareArrowsIcon />} loading={busy} disabled={comparing} onClick={compareNow} data-testid="compare-now">
            {t(comparing ? 'marketing.competitors.analysis.comparing' : 'marketing.competitors.analysis.compareNow')}
          </DuncitButton>
        )
      }
    >
      {Boolean(error) && <Alert severity="error">{parseApiError(error)}</Alert>}
      {!comparison && !error && <Skeleton variant="rectangular" height={320} sx={{ borderRadius: 2 }} data-testid="analysis-loading" />}
      {comparison && (
        <Stack spacing={2}>
          <StateLine comparison={comparison} />
          <Stack data-tour="competitors-matrix">
            <SectionCard title={t('marketing.competitors.analysis.matrixTitle')} subtitle={t('marketing.competitors.analysis.matrixSubtitle')}>
              <ScoreMatrix comparison={comparison} />
            </SectionCard>
          </Stack>
          <ComparisonSection comparison={comparison} />
        </Stack>
      )}
    </CompetitorsLayout>
  );
}
