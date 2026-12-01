import { Link as RouterLink } from 'react-router';
import { Alert, Chip, Link, Stack, Typography } from '@mui/material';
import { useDateFormat } from '@duncit/app-settings';
import { useTranslation } from '@duncit/shell';
import { roleLabelKey } from '@duncit/utils';
import type { UserDetail } from '../shared/accessTypes';
import { USER_STATE_COLOR, USER_STATE_KEY } from '../shared/labels';

/** What applies to this person right now, in a few lines. */
export default function UserSummary({ detail }: Readonly<{ detail: UserDetail }>) {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat();
  const { user } = detail;
  const query = new URLSearchParams({ user: user.user_id, name: user.user_name });
  return (
    <Stack sx={{ gap: 1 }}>
      <Stack direction="row" sx={{ flexWrap: 'wrap', alignItems: 'center', gap: 1 }}>
        <Chip size="small" color={USER_STATE_COLOR[user.state]} label={t(USER_STATE_KEY[user.state])} />
        <Link component={RouterLink} to={`/ask-duncit/logs?${query.toString()}`} variant="body2">
          {t('ai.askDuncit.users.viewLogs')}
        </Link>
      </Stack>
      <Typography variant="body2">{t('ai.askDuncit.users.rolesLine', { vars: { roles: detail.held_roles.map((role) => t(roleLabelKey(role))).join(', ') } })}</Typography>
      <Typography variant="body2" sx={{ color: 'text.secondary' }}>
        {t('ai.askDuncit.users.accountRoles', { vars: { roles: detail.account_roles.join(', ') } })}
      </Typography>
      <Typography variant="body2" sx={{ color: 'text.secondary' }}>
        {[
          t('ai.askDuncit.users.today', { vars: { messages: detail.messages_today, limit: detail.messages_per_day } }),
          t('ai.askDuncit.users.toolsLine', { vars: { allowed: detail.tools_allowed, total: detail.tools_total, approval: detail.tools_needing_approval } }),
        ].join(' · ')}
      </Typography>
      {user.state === 'SUSPENDED' && user.suspended_until && <Alert severity="error">{t('ai.askDuncit.users.suspended', { vars: { when: formatDateTime(user.suspended_until) } })}</Alert>}
      {user.customized && user.expires_at && <Alert severity="info">{t('ai.askDuncit.users.expires', { vars: { when: formatDateTime(user.expires_at) } })}</Alert>}
    </Stack>
  );
}
