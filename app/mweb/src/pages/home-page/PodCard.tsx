import { radii } from '@duncit/auth-tokens';
import { podCoverHeight } from '@duncit/utils';
import { Box, Card } from '@mui/material';
import CategoryPill from '../../components/CategoryPill';
import { AIRY, TicketEdge } from '../../components/ui-standard';
import { usePodCardText } from '../../hooks/usePodCardText';
import { pressOnKey } from '../../lib/press-key';
import PodCardInfo from './PodCardInfo';
import PodCardMedia from './PodCardMedia';

/** Every pod card's footprint — the same numbers native's PodCard draws (rule
 * 27). The height is fixed so a rail's cards line up whatever their text. */
const CARD_WIDTH = 304;
/** The 16:9 photo at this width, plus the ticket edge and the text under it. */
const CARD_HEIGHT = podCoverHeight(CARD_WIDTH) + 120;

interface Props {
  pod: any;
  onOpen: () => void;
  /** The pod's club's category name — the pill over the photo — and its icon. */
  categoryLabel?: string | null;
  categoryIcon?: string | null;
  showPlace?: boolean;
}

/**
 * The event card, as a ticket: the photo with the category at its top-left,
 * the tear line, then the date block beside the title and the time and place,
 * and at the foot the price and who is coming. Saving a pod is on its details
 * page, not on a list card. The whole card opens the pod. Native twin: PodCard.
 */
export default function PodCard({ pod, onOpen, categoryLabel, categoryIcon, showPlace = true }: Readonly<Props>) {
  const text = usePodCardText(pod, showPlace);
  const testIdPrefix = `pod-card-${pod.pod_id}`;

  return (
    <Box
      sx={{
        position: 'relative',
        flex: '0 0 auto',
        maxWidth: '100%',
        scrollSnapAlign: 'start',
        transition: 'transform 180ms ease',
        '&:hover': { transform: 'translateY(-2px)' },
      }}
    >
      <Card
        data-testid={testIdPrefix}
        onClick={onOpen}
        role="button"
        tabIndex={0}
        aria-label={text.label}
        onKeyDown={pressOnKey(onOpen)}
        sx={{
          // Never wider than its column: a list narrower than the card shrinks
          // it instead of pushing it past the screen edge. A rail's wrapper
          // never shrinks (flex 0 0 auto), so rail cards keep the full width.
          width: CARD_WIDTH,
          maxWidth: '100%',
          height: CARD_HEIGHT,
          p: 0,
          border: 0,
          borderRadius: `${radii.xs}px`,
          display: 'flex',
          flexDirection: 'column',
          cursor: 'pointer',
        }}
      >
        <Box
          data-testid={`${testIdPrefix}-photo`}
          sx={{ position: 'relative', flex: '0 0 auto', aspectRatio: '16 / 9', overflow: 'hidden', bgcolor: 'action.hover' }}
        >
          <PodCardMedia media={pod.pod_images_and_videos?.[0]} title={pod.pod_title} />
          {categoryLabel && <CategoryPill label={categoryLabel} icon={categoryIcon} />}
        </Box>
        <TicketEdge />
        <PodCardInfo title={pod.pod_title} text={text} testIdPrefix={testIdPrefix} />
      </Card>
    </Box>
  );
}
