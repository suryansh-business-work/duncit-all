import type { ReactNode } from 'react';
import { Link as RouterLink } from 'react-router';
import { Alert, LinearProgress, MenuItem, Stack, TextField } from '@mui/material';
import QueryStatsIcon from '@mui/icons-material/QueryStats';
import { DuncitButton } from '@duncit/buttons';
import { EmptyState, PageHeader } from '@duncit/ui';
import { fireAndForget, logs } from '@duncit/logs';
import { useTranslation } from '@duncit/app-settings';
import { useUserData } from '@duncit/user-context';
import { parseApiError } from '@duncit/utils';
import type { PortalTourStep } from '@duncit/ui';
import RunsGuide from '../activity-page/RunsGuide';
import { canManageCompetitors, COMPETITORS_SETTINGS_PATH } from './paths';
import type { BusinessesState } from './useBusinesses';

interface PickerProps {
  state: BusinessesState;
}

/** Which business a page is on. */
export function BusinessPicker({ state }: Readonly<PickerProps>) {
  const { t } = useTranslation();
  const { businesses, business, choose } = state;
  if (!business) return null;
  return (
    <TextField select size="small" label={t('marketing.competitors.business')} value={business.id} onChange={(event) => choose(event.target.value)} sx={{ minWidth: 220 }} data-testid="business-picker">
      {businesses.map(({ id, name }) => (
        <MenuItem key={id} value={id}>
          {name}
        </MenuItem>
      ))}
    </TextField>
  );
}

/** Nothing to show until there is a business to have competitors. */
function NoBusiness() {
  const { t } = useTranslation();
  const { user } = useUserData();
  const canManage = canManageCompetitors(user?.roles);
  const action = canManage ? (
    <DuncitButton variant="contained" component={RouterLink} to={`${COMPETITORS_SETTINGS_PATH}?selectedtab=businesses`}>
      {t('marketing.competitors.addBusiness')}
    </DuncitButton>
  ) : undefined;
  return (
    <EmptyState
      icon={<QueryStatsIcon />}
      title={t('marketing.competitors.noBusinessTitle')}
      body={t(canManage ? 'marketing.competitors.noBusinessBody' : 'marketing.competitors.noBusinessAsk')}
      action={action}
      data-testid="no-business"
    />
  );
}

interface Props {
  id: string;
  title: string;
  subtitle: string;
  summary: string;
  steps: readonly string[];
  tour: readonly PortalTourStep[];
  state: BusinessesState;
  /** Off on Settings, which is where the first business is added. */
  needsBusiness?: boolean;
  /** False while the page has nothing to show yet: the tour looks for what it points at once, when it is mounted. */
  ready?: boolean;
  /** Beside the business picker: what this page does. */
  actions?: ReactNode;
  children: ReactNode;
}

/** The frame every Competitors page shares: header, guide, the business it is on, then loading, error or the page. */
export default function CompetitorsLayout({ id, title, subtitle, summary, steps, tour, state, needsBusiness = true, ready = true, actions, children }: Readonly<Props>) {
  const { t } = useTranslation();
  const { business, loading, error, refetch } = state;
  let body: ReactNode = children;
  if (needsBusiness && loading) body = <LinearProgress data-testid="competitors-loading" aria-label={t('marketing.competitors.loading')} />;
  else if (needsBusiness && !business) body = error ? null : <NoBusiness />;

  return (
    <Stack spacing={2} sx={{ p: 2 }} data-testid={`competitors-${id}-page`}>
      <PageHeader title={title} subtitle={subtitle} />
      {ready && (!needsBusiness || business) && <RunsGuide id={`marketing.competitors.${id}`} summary={summary} steps={steps} tour={tour} />}
      {needsBusiness && (
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} useFlexGap sx={{ alignItems: { sm: 'center' }, flexWrap: 'wrap' }} data-tour="competitors-business">
          <BusinessPicker state={state} />
          {business && actions}
        </Stack>
      )}
      {Boolean(error) && (
        <Alert
          severity="error"
          data-testid="competitors-error"
          action={
            <DuncitButton size="small" color="inherit" onClick={() => fireAndForget(refetch(), logs.portal.marketing, 'competitors', 'retry')}>
              {t('marketing.competitors.retry')}
            </DuncitButton>
          }
        >
          {parseApiError(error)}
        </Alert>
      )}
      {body}
    </Stack>
  );
}
