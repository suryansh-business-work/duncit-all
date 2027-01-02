import { ButtonBase, Divider, Stack, Typography } from '@mui/material';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import { coverImageUrl, formatStatementMoney, type StoredMedia } from '@duncit/utils';
import { usePricing } from '../../../hooks/usePricing';
import { useTranslation } from '../../../i18n/useTranslation';
import { SURFACE_SX } from '../../../theme';
import PodThumb from '../../host-manage-page/PodThumb';

export interface RecentPod {
  id: string;
  pod_title: string;
  /** The venue's area, else its zone; none for a virtual pod. */
  locality?: string | null;
  no_of_spots: number;
  pod_amount: number;
  pod_type: string;
  pod_images_and_videos?: StoredMedia[] | null;
}

/** The host's latest pods in one card, each a tap away from Host Again.
 * Native twin: StartRepeatList. */
export default function StartRepeatList({
  pods,
  onRepeat,
}: Readonly<{ pods: readonly RecentPod[]; onRepeat: (podId: string) => void }>) {
  const { t } = useTranslation();
  const { currency } = usePricing();
  const podLine = (pod: RecentPod) =>
    [
      pod.locality,
      t('mweb.createPod.start.spots', { count: pod.no_of_spots }),
      pod.pod_type === 'FREE' ? t('mweb.createPod.summaryFree') : formatStatementMoney(pod.pod_amount, currency),
    ]
      .filter(Boolean)
      .join(' · ');

  return (
    <Stack divider={<Divider />} sx={{ ...SURFACE_SX, overflow: 'hidden' }}>
      {pods.map((pod) => (
        <ButtonBase
          key={pod.id}
          data-testid={`create-pod-start-repeat-${pod.id}`}
          onClick={() => onRepeat(pod.id)}
          sx={{ p: 2, gap: 1.5, justifyContent: 'flex-start', textAlign: 'left' }}
        >
          <PodThumb src={coverImageUrl(pod.pod_images_and_videos)} />
          <Stack sx={{ flex: 1, minWidth: 0 }}>
            <Typography noWrap sx={{ fontWeight: 600 }}>
              {pod.pod_title}
            </Typography>
            <Typography noWrap variant="caption" sx={{ color: 'text.secondary' }}>
              {podLine(pod)}
            </Typography>
          </Stack>
          <ChevronRightIcon sx={{ color: 'text.secondary' }} aria-hidden />
        </ButtonBase>
      ))}
    </Stack>
  );
}
