import { List, ListItemButton, ListItemText } from '@mui/material';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import { radii, spacing } from '@duncit/auth-tokens';
import { useDateFormat } from '../../utils/dateFormat';
import { useTranslation } from '../../i18n/useTranslation';
import { livePlace, type LivePod, type LiveRole } from './liveRoleGroups';

interface Props {
  role: LiveRole;
  pods: LivePod[];
  onPick: (podId: string) => void;
}

/** More than one pod under a part: pick the one to open. */
export default function LiveEventList({ role, pods, onPick }: Readonly<Props>) {
  const { t } = useTranslation();
  const { formatTime } = useDateFormat();
  return (
    <List data-testid="live-event-list" disablePadding sx={{ display: 'flex', flexDirection: 'column', gap: `${spacing.sm}px` }}>
      {pods.map((pod) => {
        const count =
          role === 'ticket' ? '' : t('mweb.liveRoles.presentCount', { vars: { present: pod.attended_count, total: pod.guest_count } });
        return (
          <li key={pod.pod_id}>
            <ListItemButton
              data-testid={`live-event-${pod.pod_id}`}
              onClick={() => onPick(pod.pod_id)}
              sx={{ minHeight: 44, border: 1, borderColor: 'divider', borderRadius: `${radii.lg}px` }}
            >
              <ListItemText
                primary={pod.title}
                secondary={[formatTime(pod.starts_at), livePlace(pod), count].filter(Boolean).join(' · ')}
                slotProps={{ primary: { sx: { fontWeight: 600 } } }}
              />
              <ChevronRightIcon aria-hidden fontSize="small" />
            </ListItemButton>
          </li>
        );
      })}
    </List>
  );
}
