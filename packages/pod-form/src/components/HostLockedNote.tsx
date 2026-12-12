import { Alert } from '@mui/material';
import LockOutlinedIcon from '@mui/icons-material/LockOutlined';
import { useFormContext } from 'react-hook-form';
import { usePodFormData } from '../context';
import type { PodFormValues } from '../types';
import { useTranslation } from '../i18n/useTranslation';

/**
 * Why each note reads as it does:
 * - `locked`: the host has no way to change it at all;
 * - `schedule`: the date, time and place, which a host can only ask to move
 *   through a change request, and whose change the server tells guests about;
 * - `spotsUpOnly`: the spots, which a host may raise but never lower.
 */
export type HostLockKind = 'locked' | 'schedule' | 'spotsUpOnly';

/**
 * The warning under a field the pod's host cannot change on their own live
 * pod. A host edits a live pod through `hostUpdatePod`, which takes only the
 * title, description, media, reel, spots (upwards) and the Smart Incentive;
 * every other field here is the staff's or the club admin's alone.
 *
 * Shown only where the editor asks for it (`config.showHostLockedNotes`) and
 * only for an existing pod: on a new pod nobody has a host's view of it yet.
 */
export default function HostLockedNote({ kind = 'locked' }: Readonly<{ kind?: HostLockKind }>) {
  const { t } = useTranslation();
  const { config } = usePodFormData();
  const { getValues } = useFormContext<PodFormValues>();
  if (!config.showHostLockedNotes || !getValues('pod_id')) return null;
  return (
    <Alert
      severity="warning"
      variant="outlined"
      icon={<LockOutlinedIcon fontSize="inherit" />}
      role="note"
      data-testid={`pod-form-host-locked-${kind}`}
      sx={{ py: 0, typography: 'caption' }}
    >
      {t(`podForm.hostLock.${kind}`)}
    </Alert>
  );
}
