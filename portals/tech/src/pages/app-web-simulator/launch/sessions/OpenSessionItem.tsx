import { Stack, Typography } from '@mui/material';
import { Link as RouterLink } from 'react-router';
import { DuncitButton } from '@duncit/buttons';
import { StatusChip } from '@duncit/ui';
import { formatDateTime, useTranslation } from '@duncit/app-settings';
import EnvironmentChip from '../../shared/EnvironmentChip';
import { labelOf } from '../../shared/labels';
import { sessionPath } from '../../shared/paths';
import { SESSION_STATUS_COLOR, SESSION_STATUS_KEY } from './labels';
import type { SessionRow } from './queries';

interface Props {
  session: SessionRow;
  canClose: boolean;
  onClose: (session: SessionRow) => Promise<void>;
}

/** One open browser: what it shows, whose it is, and the way in and out. */
export default function OpenSessionItem({ session, canClose, onClose }: Readonly<Props>) {
  const { t } = useTranslation();
  const vars = { application: session.application_name, device: session.device_name };
  const account = session.account_label || t('simulator.session.guest');
  return (
    <Stack component="li" direction={{ xs: 'column', sm: 'row' }} spacing={1.5} sx={{ py: 1.5, alignItems: { sm: 'center' } }}>
      <Stack sx={{ flex: 1, minWidth: 0 }}>
        <Typography variant="subtitle2" noWrap>
          {t('simulator.session.onDevice', { vars })}
        </Typography>
        <Typography variant="caption" sx={{ color: 'text.secondary' }}>
          {t('simulator.session.openedBy', { vars: { owner: session.owner_name, account, at: formatDateTime(session.created_at) } })}
        </Typography>
      </Stack>
      <Stack direction="row" spacing={1} useFlexGap sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
        <EnvironmentChip environment={session.environment} />
        <StatusChip status={session.status} colorMap={SESSION_STATUS_COLOR} label={labelOf(SESSION_STATUS_KEY, session.status, t)} />
        <DuncitButton size="small" component={RouterLink} to={sessionPath(session.id)} aria-label={t('simulator.session.openNamed', { vars })}>
          {t('simulator.session.open')}
        </DuncitButton>
        {canClose && (
          <DuncitButton size="small" color="error" aria-label={t('simulator.session.closeNamed', { vars })} onClick={() => onClose(session)}>
            {t('simulator.session.close')}
          </DuncitButton>
        )}
      </Stack>
    </Stack>
  );
}
