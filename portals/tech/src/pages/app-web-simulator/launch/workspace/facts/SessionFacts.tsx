import { Stack } from '@mui/material';
import { InfoRow, SectionCard, StatusChip } from '@duncit/ui';
import { formatDateTime, useTranslation } from '@duncit/app-settings';
import EnvironmentChip from '../../../shared/EnvironmentChip';
import { pixels } from '../../../shared/format';
import { BROWSER_KEY, NETWORK_KEY, labelOf } from '../../../shared/labels';
import { AUTH_STATUS_KEY, SESSION_MODE_KEY, SESSION_STATUS_COLOR, SESSION_STATUS_KEY } from '../../sessions/labels';
import type { Viewport } from '../live/input';
import type { LiveInfo, WorkspaceSession } from '../queries';
import SessionTimer from './SessionTimer';

interface Props {
  session: WorkspaceSession;
  info: LiveInfo | null;
  viewport: Viewport;
}

const WRAP = { wordBreak: 'break-word' } as const;

/** How this session was opened and where it is now. */
export default function SessionFacts({ session, info, viewport }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <SectionCard title={t('simulator.workspace.facts')}>
      <Stack spacing={1}>
        <InfoRow
          label={t('shell.common.status')}
          value={<StatusChip status={session.status} colorMap={SESSION_STATUS_COLOR} label={labelOf(SESSION_STATUS_KEY, session.status, t)} />}
        />
        <InfoRow label={t('simulator.session.environment')} value={<EnvironmentChip environment={session.environment} />} />
        <InfoRow label={t('simulator.session.application')} value={session.application_name} />
        <InfoRow label={t('simulator.session.device')} value={session.device_name} />
        <InfoRow label={t('simulator.workspace.viewport')} value={pixels(viewport.width, viewport.height)} />
        <InfoRow label={t('simulator.session.browser')} value={labelOf(BROWSER_KEY, session.browser, t)} />
        <InfoRow label={t('simulator.session.network')} value={labelOf(NETWORK_KEY, session.network_profile, t)} />
        <InfoRow label={t('simulator.session.colMode')} value={labelOf(SESSION_MODE_KEY, session.mode, t)} />
        <InfoRow label={t('simulator.session.account')} value={session.account_label || t('simulator.session.guest')} />
        <InfoRow label={t('simulator.session.signIn')} value={labelOf(AUTH_STATUS_KEY, session.auth_status, t)} />
        {session.verified_roles.length > 0 && <InfoRow label={t('simulator.workspace.verifiedRoles')} value={session.verified_roles.join(', ')} valueSx={WRAP} />}
        <InfoRow label={t('simulator.workspace.changes')} value={session.read_only ? t('simulator.workspace.readOnly') : t('simulator.workspace.mayChange')} />
        <InfoRow label={t('simulator.workspace.pageTitle')} value={info?.title || session.title || '—'} valueSx={WRAP} />
        <InfoRow label={t('simulator.workspace.address')} value={info?.url || session.url || '—'} valueSx={WRAP} />
        <InfoRow label={t('simulator.session.owner')} value={session.owner_name} />
        <InfoRow label={t('simulator.session.colStarted')} value={formatDateTime(session.created_at)} />
        <InfoRow label={t('simulator.workspace.openFor')} value={<SessionTimer session={session} />} />
      </Stack>
    </SectionCard>
  );
}
