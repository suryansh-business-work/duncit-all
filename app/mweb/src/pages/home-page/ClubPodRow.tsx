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
  flush = false,
  detail,
}: Readonly<{
  pod: CardPod;
  onOpen: () => void;
  /** The Clubs list's card already shows a photo, so its row leaves it out. */
  hideThumb?: boolean;
  /** On the page itself rather than inside a card: no side padding. */
  flush?: boolean;
  /** One more fact after the time and price, e.g. the area. */
  detail?: string | null;
}>) {
  const text = usePodCardText(pod);
  return (
    <ButtonBase
      data-testid={`pod-card-${pod.pod_id}`}
      aria-label={[text.label, detail?.trim()].filter(Boolean).join(', ')}
      onClick={onOpen}
      sx={{ width: '100%', height: 72, px: flush ? 0 : 2, gap: 1.5, justifyContent: 'flex-start', textAlign: 'left' }}
    >
      <DateBlock day={text.day} month={text.month} />
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Typography noWrap sx={{ fontSize: 15, fontWeight: 600, lineHeight: '24px' }}>
          {pod.pod_title}
        </Typography>
        <Typography noWrap sx={{ fontSize: 13, lineHeight: '20px', color: 'text.secondary' }}>
          {[text.timeText, text.priceText, detail?.trim()].filter(Boolean).join(' · ')}
        </Typography>
      </Box>
      {!hideThumb && <PodThumb pod={pod} width={72} radius={8} />}
    </ButtonBase>
  );
}
