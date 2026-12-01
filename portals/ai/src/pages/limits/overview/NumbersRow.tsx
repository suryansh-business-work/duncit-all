import { Box } from '@mui/material';
import { StatCard } from '@duncit/ui';
import { useTranslation } from '@duncit/shell';
import { aiTokens, aiUsd } from '@duncit/utils';
import GroupIcon from '@mui/icons-material/Group';
import WarningAmberIcon from '@mui/icons-material/WarningAmber';
import BlockIcon from '@mui/icons-material/Block';
import MarkEmailUnreadIcon from '@mui/icons-material/MarkEmailUnread';
import PaymentsIcon from '@mui/icons-material/Payments';
import CardMembershipIcon from '@mui/icons-material/CardMembership';
import type { LimitsOverview } from '../queries';

/** The figures worth a glance, each opening the page behind it. */
export default function NumbersRow({ overview }: Readonly<{ overview: LimitsOverview }>) {
  const { t } = useTranslation();
  const { subscription } = overview;
  const stopped = overview.people_reached + overview.people_blocked;
  return (
    <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr', lg: 'repeat(3, 1fr)' } }}>
      <StatCard
        icon={<PaymentsIcon fontSize="small" />}
        label={t('ai.limits.overview.spent')}
        value={aiUsd(overview.used_usd)}
        hint={t('ai.limits.overview.spentHint', { vars: { calls: aiTokens(overview.calls), tokens: aiTokens(overview.used_tokens) } })}
        to="/limits/history"
        testId="ai-limits-spent"
      />
      <StatCard icon={<GroupIcon fontSize="small" />} label={t('ai.limits.overview.people')} value={String(overview.people_total)} hint={t('ai.limits.overview.peopleHint')} to="/limits/people" testId="ai-limits-people" />
      <StatCard
        icon={<WarningAmberIcon fontSize="small" />}
        label={t('ai.limits.overview.near')}
        value={String(overview.people_near)}
        hint={t('ai.limits.overview.nearHint')}
        to="/limits/people"
        testId="ai-limits-near"
      />
      <StatCard
        icon={<BlockIcon fontSize="small" />}
        label={t('ai.limits.overview.stopped')}
        value={String(stopped)}
        hint={t('ai.limits.overview.stoppedHint', { vars: { refused: aiTokens(overview.blocked_calls) } })}
        to="/limits/people"
        testId="ai-limits-stopped"
      />
      <StatCard
        icon={<MarkEmailUnreadIcon fontSize="small" />}
        label={t('ai.limits.overview.requests')}
        value={String(overview.pending_requests)}
        hint={t('ai.limits.overview.requestsHint')}
        to="/limits/requests"
        testId="ai-limits-requests"
      />
      <StatCard
        icon={<CardMembershipIcon fontSize="small" />}
        label={t('ai.limits.overview.subscription')}
        value={aiTokens(subscription.calls)}
        hint={t('ai.limits.overview.subscriptionHint', { vars: { people: subscription.people, cost: aiUsd(subscription.duncit_cost_usd) } })}
        to="/limits/subscriptions"
        testId="ai-limits-subscription"
      />
    </Box>
  );
}
