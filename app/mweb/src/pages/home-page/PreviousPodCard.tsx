import { ButtonBase, Typography } from '@mui/material';
import { radii } from '@duncit/auth-tokens';
import { AIRY } from '../../components/ui-standard';
import { usePodCardText } from '../../hooks/usePodCardText';
import PodThumb from './PodThumb';
import type { CardPod } from '../../utils/cardTypes';

/** The small card's width — native's PREVIOUS_CARD. */
export const PREVIOUS_CARD_WIDTH = 192;

/** A pod that is over, small: its photo, its title, and the day with who turned
 * up. Native twin: PreviousPodCard. */
export default function PreviousPodCard({ pod, onOpen }: Readonly<{ pod: CardPod; onOpen: () => void }>) {
  const text = usePodCardText(pod);
  return (
    <ButtonBase
      data-testid={`pod-card-${pod.pod_id}`}
      aria-label={text.label}
      onClick={onOpen}
      sx={{
        width: PREVIOUS_CARD_WIDTH,
        flex: '0 0 auto',
        display: 'block',
        textAlign: 'left',
        borderRadius: `${radii.xs}px`,
        scrollSnapAlign: 'start',
      }}
    >
      <PodThumb pod={pod} width={PREVIOUS_CARD_WIDTH} />
      <Typography noWrap sx={{ mt: 1, fontSize: 15, fontWeight: 600, lineHeight: '24px' }}>
        {pod.pod_title}
      </Typography>
      <Typography noWrap sx={{ fontSize: 13, lineHeight: '20px', color: 'text.secondary' }}>
        {[`${text.day} ${text.month}`.trim(), text.joiningText || text.spotsText].filter(Boolean).join(' · ')}
      </Typography>
    </ButtonBase>
  );
}
