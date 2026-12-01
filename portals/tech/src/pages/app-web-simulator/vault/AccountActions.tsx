import { Stack } from '@mui/material';
import BlockIcon from '@mui/icons-material/Block';
import EditIcon from '@mui/icons-material/Edit';
import GroupIcon from '@mui/icons-material/Group';
import LockResetIcon from '@mui/icons-material/LockReset';
import PlayArrowIcon from '@mui/icons-material/PlayArrow';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/app-settings';
import { useSimulatorAccess } from '../shared/access';
import type { AccountDialog } from './AccountDialogs';
import { hasSignInDetails, stateOf } from './labels';
import type { AccountRow } from './queries';

interface Props {
  account: AccountRow;
  busy: boolean;
  onOpen: (dialog: AccountDialog) => void;
  onTest: () => void;
}

/** What this person may do to this account now. A revoked account has nothing left to do. */
export default function AccountActions({ account, busy, onOpen, onTest }: Readonly<Props>) {
  const { t } = useTranslation();
  const { can } = useSimulatorAccess();
  const details = hasSignInDetails(account.auth_type);
  if (account.status !== 'ACTIVE') return null;
  return (
    <Stack direction="row" useFlexGap spacing={1} sx={{ flexWrap: 'wrap' }}>
      {can('simulator.credentials.use') && details && stateOf(account) === 'ACTIVE' && (
        <DuncitButton size="small" variant="contained" startIcon={<PlayArrowIcon />} loading={busy} onClick={onTest}>
          {t('simulatorAdmin.vault.test')}
        </DuncitButton>
      )}
      {can('simulator.credentials.update') && (
        <DuncitButton size="small" variant="outlined" startIcon={<EditIcon />} disabled={busy} onClick={() => onOpen('edit')}>
          {t('shell.common.edit')}
        </DuncitButton>
      )}
      {can('simulator.credentials.manage_access') && (
        <DuncitButton size="small" variant="outlined" startIcon={<GroupIcon />} disabled={busy} onClick={() => onOpen('access')}>
          {t('simulatorAdmin.vault.accessTitle')}
        </DuncitButton>
      )}
      {can('simulator.credentials.rotate') && details && (
        <DuncitButton size="small" variant="outlined" startIcon={<LockResetIcon />} disabled={busy} onClick={() => onOpen('rotate')}>
          {t('simulatorAdmin.vault.rotate')}
        </DuncitButton>
      )}
      {can('simulator.credentials.revoke') && (
        <DuncitButton size="small" variant="outlined" color="error" startIcon={<BlockIcon />} disabled={busy} onClick={() => onOpen('revoke')}>
          {t('simulatorAdmin.vault.revoke')}
        </DuncitButton>
      )}
    </Stack>
  );
}
