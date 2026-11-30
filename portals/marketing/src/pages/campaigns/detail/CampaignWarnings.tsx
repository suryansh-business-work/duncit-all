import { Link as RouterLink } from 'react-router';
import { Alert, Link } from '@mui/material';
import { useDateFormat, useTranslation } from '@duncit/app-settings';
import { useUserData } from '@duncit/user-context';
import { APPROVALS_PATH } from '../../../lib/routes';
import { isSocialChannel, mayApprovePosts } from '../channels';
import type { CampaignRow } from '../queries';
import { useCampaignNumbers } from '../rates';

/** A post that waits for a reviewer, with the way there for whoever may say yes. */
function ApprovalAlert() {
  const { t } = useTranslation();
  const { user } = useUserData();
  return (
    <Alert severity="warning">
      {t('marketing.campaigns.post.approval')}{' '}
      {mayApprovePosts(user?.roles) && (
        <Link component={RouterLink} to={APPROVALS_PATH} color="inherit">
          {t('marketing.campaigns.post.openApprovals')}
        </Link>
      )}
    </Alert>
  );
}

/** What went wrong, and what it is waiting for. */
export default function CampaignWarnings({ campaign }: Readonly<{ campaign: CampaignRow }>) {
  const { t } = useTranslation();
  const numbers = useCampaignNumbers();
  const { formatDateTime } = useDateFormat({ timeZoneAware: true });
  const { channel, error, hold_until, hold_reason, state, stats } = campaign;
  const time = hold_until ? formatDateTime(hold_until) : '';
  const going = isSocialChannel(channel)
    ? t('marketing.campaigns.post.sending', { count: stats.sent, vars: { n: numbers.count(stats.sent) } })
    : t('marketing.campaigns.detail.sending', { count: stats.pending, vars: { n: numbers.count(stats.pending) } });

  return (
    <>
      {error && <Alert severity="error">{error}</Alert>}
      {hold_reason === 'APPROVAL' && <ApprovalAlert />}
      {time && (
        <Alert severity="warning">
          {hold_reason === 'QUIET_HOURS' ? t('marketing.campaigns.detail.quiet', { vars: { time } }) : t('marketing.campaigns.detail.held', { vars: { time } })}
        </Alert>
      )}
      {state === 'SENDING' && (
        <Alert severity="info" role="status">
          {going}
        </Alert>
      )}
    </>
  );
}
