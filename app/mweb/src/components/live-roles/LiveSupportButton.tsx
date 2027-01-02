import { useNavigate } from 'react-router';
import { DuncitButton } from '@duncit/buttons';
import { radii } from '@duncit/auth-tokens';
import { SUPPORT_FLAGS } from '@duncit/utils';
import { useFeatureFlag } from '../../hooks/useFeatureFlag';
import { useTranslation } from '../../i18n/useTranslation';
import type { LivePod } from './liveRoleGroups';
import { INK_OUTLINE_SX, liveButtonSx } from './liveStyles';

interface Props {
  pod: Pick<LivePod, 'pod_id' | 'title'>;
  labelKey?: string;
  /** Filled where it is the page's one action; outlined beside another. */
  variant?: 'solid' | 'outline';
}

/**
 * Opens the support ticket form with this pod already attached. Like the pod
 * page's own door, it goes while ticket creation is switched off.
 */
export default function LiveSupportButton({ pod, labelKey = 'mweb.liveRoles.raiseTicket', variant = 'solid' }: Readonly<Props>) {
  const navigate = useNavigate();
  const { t } = useTranslation();
  const open = useFeatureFlag(SUPPORT_FLAGS.TICKET_OPEN, true);
  if (!open) return null;
  const params = new URLSearchParams({ podId: pod.pod_id, podTitle: pod.title });
  const solid = variant === 'solid';
  return (
    <DuncitButton
      data-testid="live-support"
      variant={solid ? 'contained' : 'outlined'}
      color={solid ? 'primary' : 'inherit'}
      fullWidth
      onClick={() => navigate(`/support/tickets?${params.toString()}`)}
      sx={{ ...liveButtonSx('lg', radii.lg), ...(solid ? {} : INK_OUTLINE_SX), flexShrink: 0 }}
    >
      {t(labelKey)}
    </DuncitButton>
  );
}
