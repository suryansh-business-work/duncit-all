import { Box, ButtonBase, Typography } from '@mui/material';
import { DateBlock } from '../../components/ui-standard';
import { usePodCardText } from '../../hooks/usePodCardText';
import PodThumb from './PodThumb';
import type { CardPod } from '../../utils/cardTypes';

/** One pod inside a club's card: the date block, the title over the time and
 * price, and its photo. Native twin: ClubPodRow. */
export default function ClubPodRow({
  pod,
  onOpen,
  hideThumb = false,
}: Readonly<{
  pod: CardPod;
  onOpen: () => void;
  /** The Clubs list's card already shows a photo, so its row leaves it out. */
  hideThumb?: boolean;
}>) {
  const text = usePodCardText(pod);
  return (
    <ButtonBase
      data-testid={`pod-card-${pod.pod_id}`}
      aria-label={text.label}
      onClick={onOpen}
      sx={{ width: '100%', height: 72, px: 2, gap: 1.5, justifyContent: 'flex-start', textAlign: 'left' }}
    >
      <DateBlock day={text.day} month={text.month} />
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Typography noWrap sx={{ fontSize: 15, fontWeight: 600, lineHeight: '24px' }}>
          {pod.pod_title}
        </Typography>
        <Typography noWrap sx={{ fontSize: 13, lineHeight: '20px', color: 'text.secondary' }}>
          {[text.timeText, text.priceText].filter(Boolean).join(' · ')}
        </Typography>
      </Box>
      {!hideThumb && <PodThumb pod={pod} width={72} radius={8} />}
    </ButtonBase>
  );
}
