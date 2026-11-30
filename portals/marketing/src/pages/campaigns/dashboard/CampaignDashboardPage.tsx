import { useMemo } from 'react';
import { useQuery } from '@apollo/client/react';
import { useNavigate } from 'react-router';
import { Skeleton, Stack } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import { DuncitButton } from '@duncit/buttons';
import { PageHeader, QueryGuard } from '@duncit/ui';
import { CAMPAIGN_CHANNELS, parseApiError } from '@duncit/utils';
import { useDateFormat, useTranslation } from '@duncit/app-settings';
import { useUserData } from '@duncit/user-context';
import AnalyticsFilterBar from '../../analytics-shared/AnalyticsFilterBar';
import { useAnalyticsWindow } from '../../analytics-shared/useAnalyticsWindow';
import { isSocialChannel, mayUseChannel, newCampaignPath } from '../channels';
import { channelLabel } from '../labels';
import { hasWizard } from '../registry';
import { dayWindow } from '../time';
import DashboardBody from './DashboardBody';
import { CAMPAIGN_DASHBOARD, type CampaignDashboardHalves } from './queries';

/** Campaigns › Dashboard: what went out, what people did with it, and what needs somebody now. */
export default function CampaignDashboardPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { user } = useUserData();
  const roles = user?.roles;
  const format = useDateFormat({ timeZoneAware: true });
  const range = useAnalyticsWindow();
  const { from, to } = range.input;
  const channels = useMemo(() => CAMPAIGN_CHANNELS.filter((channel) => mayUseChannel(roles, channel)), [roles]);
  const variables = useMemo(() => {
    const messages = channels.filter((channel) => !isSocialChannel(channel));
    const posts = channels.filter(isSocialChannel);
    return { ...dayWindow(format, { from, to }), messages, withMessages: messages.length > 0, posts, withPosts: posts.length > 0 };
  }, [channels, format, from, to]);
  const { data, loading, error } = useQuery<CampaignDashboardHalves>(CAMPAIGN_DASHBOARD, { variables, fetchPolicy: 'no-cache', skip: channels.length === 0 });
  const writable = channels.filter(hasWizard);

  return (
    <Stack spacing={2} data-testid="campaign-dashboard">
      <PageHeader
        title={t('marketing.campaigns.dashboard.title')}
        subtitle={t('marketing.campaigns.dashboard.subtitle')}
        actions={writable.map((channel) => (
          <DuncitButton key={channel} variant="contained" startIcon={<AddIcon />} onClick={() => navigate(newCampaignPath(channel))}>
            {t('marketing.campaigns.newOf', { vars: { channel: channelLabel(t, channel) } })}
          </DuncitButton>
        ))}
      />
      <AnalyticsFilterBar range={range} showPlatforms={false} />
      <QueryGuard
        loading={loading && !data}
        error={error}
        errorText={error && parseApiError(error, t('marketing.campaigns.dashboard.loadFailed'))}
        skeleton={<Skeleton variant="rounded" height={320} role="status" aria-label={t('marketing.campaigns.dashboard.loading')} data-testid="dashboard-loading" />}
      >
        {() => data && <DashboardBody messages={data.messages} posts={data.posts} />}
      </QueryGuard>
    </Stack>
  );
}
