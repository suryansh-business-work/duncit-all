import { Alert, Chip, Stack } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { StatusChip } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import EnvironmentChip from '../../../shared/EnvironmentChip';
import { labelOf } from '../../../shared/labels';
import type { Connection } from '../live/useLiveSession';
import type { LiveInfo, WorkspaceSession } from '../queries';
import type { Rights } from '../rights';
import { CONNECTION_COLOR, CONNECTION_KEY, REFUSAL_KEY } from './labels';

interface Props {
  session: WorkspaceSession;
  info: LiveInfo | null;
  rights: Rights;
  connection: Connection;
  refusal: string;
  onReconnect: () => void;
}

/** Everything the person must know before they press something: where, as whom, and whether it works now. */
export default function ScreenStatus({ session, info, rights, connection, refusal, onReconnect }: Readonly<Props>) {
  const { t } = useTranslation();
  const lost = session.live && (connection === 'STOPPED' || connection === 'REFUSED');
  return (
    <Stack spacing={1}>
      <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap' }}>
        <EnvironmentChip environment={session.environment} />
        <Chip size="small" variant="outlined" label={session.account_label || t('simulator.session.guest')} />
        {session.read_only && <Chip size="small" color="info" variant="outlined" label={t('simulator.workspace.readOnly')} />}
        <Chip size="small" variant="outlined" label={session.control === 'AI' ? t('simulator.actor.ai') : t('simulator.actor.human')} />
        {session.live && (
          <Stack direction="row" spacing={1} role="status">
            <StatusChip status={connection} colorMap={CONNECTION_COLOR} label={labelOf(CONNECTION_KEY, connection, t)} />
            {info && (
              <Chip
                size="small"
                color={info.guard_ok ? 'success' : 'warning'}
                label={info.guard_ok ? t('simulator.workspace.guardOn') : t('simulator.workspace.guardWaiting')}
              />
            )}
          </Stack>
        )}
      </Stack>
      {rights.blocked !== '' && <Alert severity="info">{t(rights.blocked)}</Alert>}
      {lost && (
        <Alert
          severity="warning"
          action={
            <DuncitButton color="inherit" size="small" onClick={onReconnect}>
              {t('simulator.connection.again')}
            </DuncitButton>
          }
        >
          {t('simulator.connection.lost')}
        </Alert>
      )}
      {refusal !== '' && rights.blocked === '' && <Alert severity="warning">{t(REFUSAL_KEY[refusal] ?? 'simulator.refusal.other')}</Alert>}
    </Stack>
  );
}
