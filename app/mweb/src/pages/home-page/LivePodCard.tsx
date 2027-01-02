import { Box, ButtonBase, Stack, Typography } from '@mui/material';
import ChevronRightRoundedIcon from '@mui/icons-material/ChevronRightRounded';
import { AIRY } from '../../components/ui-standard';
import { usePodCardText } from '../../hooks/usePodCardText';
import { useTranslation } from '../../i18n/useTranslation';
import { formatTime } from '../../utils/dateFormat';
import PodThumb from './PodThumb';
import type { CardPod } from '../../utils/cardTypes';

interface Props {
  pod: CardPod;
  /** The only live pod takes the whole row; with more, the next one peeks in. */
  alone: boolean;
  onOpen: () => void;
}

/** A pod that is on right now, as a slim ticket: its photo, "Live now", the
 * title, and when it ends with who joined. Native twin: LivePodCard. */
export default function LivePodCard({ pod, alone, onOpen }: Readonly<Props>) {
  const { t } = useTranslation();
  const text = usePodCardText(pod);
  const ends = formatTime(pod.pod_end_date_time ?? null);
  const live = t('mweb.home.liveNow');
  const line = [ends ? t('mweb.home.endsAt', { vars: { time: ends } }) : '', text.joiningText]
    .filter(Boolean)
    .join(' · ');
  return (
    <ButtonBase
      data-testid={`pod-card-${pod.pod_id}`}
      aria-label={`${text.label}, ${live}`}
      onClick={onOpen}
      sx={{
        width: `min(${alone ? '100cqw' : '100cqw - 32px'}, 440px)`,
        flex: '0 0 auto',
        p: 1,
        gap: 2,
        justifyContent: 'flex-start',
        textAlign: 'left',
        borderRadius: AIRY.radius,
        bgcolor: 'background.paper',
        scrollSnapAlign: 'start',
      }}
    >
      <PodThumb pod={pod} width={96} radius={12} />
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Stack direction="row" spacing={1} sx={{ alignItems: 'center', color: 'success.main' }}>
          <Box aria-hidden sx={{ width: 8, height: 8, borderRadius: '50%', bgcolor: 'currentColor' }} />
          <Typography component="span" sx={{ fontSize: 12, fontWeight: 700, lineHeight: '16px' }}>
            {live}
          </Typography>
        </Stack>
        <Typography noWrap sx={{ fontSize: 16, fontWeight: 600, lineHeight: '24px' }}>
          {pod.pod_title}
        </Typography>
        <Typography noWrap sx={{ fontSize: 13, lineHeight: '20px', color: 'text.secondary' }}>
          {line || text.spotsText}
        </Typography>
      </Box>
      <ChevronRightRoundedIcon aria-hidden sx={{ color: 'text.secondary' }} />
    </ButtonBase>
  );
}
