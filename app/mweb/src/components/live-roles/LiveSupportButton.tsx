import { useNavigate } from 'react-router';
import SupportAgentIcon from '@mui/icons-material/SupportAgent';
import { DuncitButton } from '@duncit/buttons';
import { SUPPORT_FLAGS } from '@duncit/utils';
import { useFeatureFlag } from '../../hooks/useFeatureFlag';
import { useTranslation } from '../../i18n/useTranslation';
import type { LivePod } from './liveRoleGroups';

/**
 * Opens the support ticket form with this pod already attached. Like the pod
 * page's own door, it goes while ticket creation is switched off.
 */
export default function LiveSupportButton({
  pod,
  label,
}: Readonly<{ pod: Pick<LivePod, 'pod_id' | 'title'>; label: string }>) {
  const navigate = useNavigate();
  const { t } = useTranslation();
  const open = useFeatureFlag(SUPPORT_FLAGS.TICKET_OPEN, true);
  if (!open) return null;
  const params = new URLSearchParams({ podId: pod.pod_id, podTitle: pod.title });
  return (
    <DuncitButton
      data-testid="live-support"
      variant="outlined"
      fullWidth
      startIcon={<SupportAgentIcon />}
      onClick={() => navigate(`/support/tickets?${params.toString()}`)}
      sx={{ minHeight: 44 }}
    >
      {t(label)}
    </DuncitButton>
  );
}
