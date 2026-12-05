import { useCallback, useState } from 'react';
import { useParams } from 'react-router';
import { useQuery } from '@apollo/client/react';
import { Skeleton } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { PageErrorBoundary, useTranslation } from '@duncit/shell';
import { getToken } from '../../../lib/session';
import { LIVE_DASHBOARD_LINK_INFO } from '../documents';
import { forgetPass, readPass, refusalOf } from './linkPass';
import SharedBoard from './SharedBoard';
import SharedNotice from './SharedNotice';
import UnlockPanel from './UnlockPanel';

/** The notice for each way a link can end. */
const ENDED: Record<string, string> = {
  LINK_EXPIRED: 'admin.liveUsers.shared.expired',
  LINK_REVOKED: 'admin.liveUsers.shared.revoked',
  FORBIDDEN: 'admin.liveUsers.shared.forbidden',
};

function SignInNotice({ token }: Readonly<{ token: string }>) {
  const { t } = useTranslation();
  const back = encodeURIComponent(`/live/${token}`);
  return (
    <SharedNotice id="sign-in" title={t('admin.liveUsers.shared.signIn')} body={t('admin.liveUsers.shared.signInBody')}>
      <DuncitButton variant="contained" href={`/login?redirect=${back}`} data-testid="live-shared-sign-in-button">
        {t('admin.liveUsers.shared.signInButton')}
      </DuncitButton>
    </SharedNotice>
  );
}

function SharedLink({ token }: Readonly<{ token: string }>) {
  const { t } = useTranslation();
  const { data, error, loading } = useQuery(LIVE_DASHBOARD_LINK_INFO, { variables: { token } });
  const [pass, setPass] = useState(() => readPass(token));
  const [refusal, setRefusal] = useState<string | null>(null);

  const onRefused = useCallback(
    (code: string) => {
      if (code === 'PASSWORD_REQUIRED') {
        // The pass ran out or the password changed: ask again.
        forgetPass(token);
        setPass(null);
        return;
      }
      setRefusal(code);
    },
    [token]
  );

  if (loading && !data) return <Skeleton variant="rectangular" sx={{ height: '100dvh' }} data-testid="live-shared-loading" />;
  const link = data?.liveDashboardLinkInfo;
  const code = refusal ?? (link?.state && link.state !== 'ACTIVE' ? `LINK_${link.state}` : refusalOf(error));
  if (code && ENDED[code]) return <SharedNotice id="ended" title={t(ENDED[code])} />;
  if (!link) return <SharedNotice id="not-found" title={t('admin.liveUsers.shared.notFound')} />;
  if (link.access === 'SIGNED_IN' && (code === 'UNAUTHENTICATED' || !getToken())) return <SignInNotice token={token} />;
  if (link.access === 'PASSWORD' && !pass) return <UnlockPanel token={token} onUnlocked={setPass} />;
  return <SharedBoard token={token} pass={link.access === 'PASSWORD' ? pass : null} link={link} onRefused={onRefused} />;
}

/**
 * /live/:token — the dashboard through a share link. It stands outside the
 * console's sign-in on purpose: a PUBLIC link needs nothing, a PASSWORD link
 * its password, and only a SIGNED_IN link sends the viewer to sign in. Every
 * figure comes from the server, which checks the link again on each reading.
 */
export default function SharedLivePage() {
  const { token = '' } = useParams();
  return (
    <PageErrorBoundary>
      <SharedLink key={token} token={token} />
    </PageErrorBoundary>
  );
}
