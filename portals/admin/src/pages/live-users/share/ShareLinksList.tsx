import { useState } from 'react';
import { useMutation, useQuery } from '@apollo/client/react';
import { Alert, Chip, Divider, Skeleton, Stack, Typography } from '@mui/material';
import ContentCopyIcon from '@mui/icons-material/ContentCopy';
import LinkOffIcon from '@mui/icons-material/LinkOff';
import { DuncitIconButton } from '@duncit/buttons';
import { ConfirmDialog } from '@duncit/dialogs';
import { formatDateTime } from '@duncit/app-settings';
import { createLogger, fireAndForget } from '@duncit/logs';
import { useTranslation } from '@duncit/shell';
import { LIVE_DASHBOARD_LINKS, REVOKE_LIVE_DASHBOARD_LINK, type LiveDashboardLink } from '../documents';
import { count } from '../format';
import { ACCESS_COPY, LINK_STATE_LOOK } from '../labels';

const LOGGER = createLogger('portal');

/** The links made so far, newest first: copy one again, or revoke it everywhere at once. */
export default function ShareLinksList({ onCopy }: Readonly<{ onCopy: (text: string) => void }>) {
  const { t } = useTranslation();
  const { data, loading, error } = useQuery(LIVE_DASHBOARD_LINKS, { fetchPolicy: 'cache-and-network' });
  const [revoke, revoking] = useMutation(REVOKE_LIVE_DASHBOARD_LINK);
  const [asked, setAsked] = useState<LiveDashboardLink | null>(null);
  const [failed, setFailed] = useState(false);
  const links = data?.liveDashboardLinks ?? [];

  const confirmRevoke = async (link: LiveDashboardLink) => {
    try {
      await revoke({ variables: { id: link.id } });
      setFailed(false);
    } catch (cause) {
      LOGGER.warn('live-users', 'revoke', { error: cause });
      setFailed(true);
    }
    setAsked(null);
  };

  let body;
  if (loading && !data) body = <Skeleton variant="rounded" sx={{ height: (theme) => theme.spacing(8) }} />;
  else if (error && !data) body = <Alert severity="error">{t('admin.liveUsers.loadFailed')}</Alert>;
  else if (links.length === 0) body = <Typography variant="body2" sx={{ color: 'text.secondary' }} data-testid="live-links-empty">{t('admin.liveUsers.share.noLinks')}</Typography>;
  else
    body = (
      <Stack component="ul" divider={<Divider component="li" />} sx={{ listStyle: 'none', p: 0, m: 0 }}>
        {links.map((link) => {
          const look = LINK_STATE_LOOK[link.state];
          const shown = link.short_url ?? link.url;
          return (
            <Stack component="li" key={link.id} direction="row" spacing={1} sx={{ alignItems: 'center', py: 1 }} data-testid={`live-link-row-${link.id}`}>
              <Stack sx={{ flex: 1, minWidth: 0 }}>
                <Typography variant="body2" sx={{ fontWeight: 600 }} noWrap>
                  {link.label}
                </Typography>
                <Typography variant="caption" sx={{ color: 'text.secondary' }} noWrap>
                  {[t(ACCESS_COPY[link.access].label), t('admin.liveUsers.share.views', { vars: { count: count(link.view_count) } }), t('admin.liveUsers.share.expires', { vars: { date: formatDateTime(link.expires_at) } })].join(' · ')}
                </Typography>
              </Stack>
              <Chip size="small" variant="outlined" color={look.color} label={t(look.label)} />
              <DuncitIconButton size="small" aria-label={t('admin.liveUsers.actions.copy')} onClick={() => onCopy(shown)} disabled={link.state !== 'ACTIVE'} data-testid={`live-link-copy-${link.id}`}>
                <ContentCopyIcon fontSize="small" />
              </DuncitIconButton>
              <DuncitIconButton size="small" aria-label={t('admin.liveUsers.share.revoke')} onClick={() => setAsked(link)} disabled={link.state !== 'ACTIVE'} data-testid={`live-link-revoke-${link.id}`}>
                <LinkOffIcon fontSize="small" />
              </DuncitIconButton>
            </Stack>
          );
        })}
      </Stack>
    );

  return (
    <Stack spacing={1} data-testid="live-links">
      <Typography variant="subtitle2">{t('admin.liveUsers.share.links')}</Typography>
      {failed && <Alert severity="error" data-testid="live-revoke-failed">{t('admin.liveUsers.share.revokeFailed')}</Alert>}
      {body}
      {asked && (
        <ConfirmDialog
          open
          title={t('admin.liveUsers.share.revokeTitle')}
          message={t('admin.liveUsers.share.revokeBody', { vars: { label: asked.label } })}
          confirmLabel={t('admin.liveUsers.share.revoke')}
          destructive
          busy={revoking.loading}
          onConfirm={() => fireAndForget(confirmRevoke(asked), LOGGER, 'live-users', 'revoke')}
          onClose={() => setAsked(null)}
        />
      )}
    </Stack>
  );
}
