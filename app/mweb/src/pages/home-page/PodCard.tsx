import { Box, Card } from '@mui/material';
import { usePricing } from '../../hooks/usePricing';
import { useTranslation } from '../../i18n/useTranslation';
import PodCardMedia from './PodCardMedia';
import PodCardInfo from './PodCardInfo';
import { PodCategoryPill, PodDatePill, PodSaveButton } from './PodCardOverlays';
import { podPhase, podSeatsTaken } from '@duncit/utils';
import { formatDateTime } from '../../utils/dateFormat';

/** Every pod card's footprint — the same numbers native's PodCard draws (rule
 * 27). The height is fixed so a rail's cards line up whatever their text. */
const CARD_WIDTH = 268;
const CARD_HEIGHT = 240;
/** The row layout (a club's "Upcoming at" card): one wide card a screen across, the image on the left. */
const ROW_WIDTH = 'min(340px, calc(100vw - 48px))';
const ROW_HEIGHT = 136;

/**
 * The event card: a white card with the pod's image on top (the date pill and
 * the save button over it, the category at its foot), then who is coming, the
 * title with the price beside it, and the host/place line. The whole card
 * opens the pod.
 */
export default function PodCard({
  pod,
  onOpen,
  hostName,
  categoryLabel,
  saved,
  saving,
  onToggleSave,
  showPlace = true,
  layout = 'stacked',
}: Readonly<{
  pod: any;
  onOpen: () => void;
  hostName?: string | null;
  /** The pod's club's category name — the pill over the image. */
  categoryLabel?: string | null;
  /** Save state; omit both to hide the button (e.g. signed-out rails). */
  saved?: boolean;
  /** The toggle is in flight for THIS pod — the icon becomes a spinner. */
  saving?: boolean;
  onToggleSave?: () => void;
  showPlace?: boolean;
  /** `row`: the image on the left and the text beside it (the design standard's club card). */
  layout?: 'stacked' | 'row';
}>) {
  const isFree = pod.pod_type === 'FREE';
  const { format } = usePricing();
  const { t } = useTranslation();
  const placeText = showPlace ? [pod.place_label, pod.place_detail].filter(Boolean).join(' - ') : '';
  const hostText = hostName ? t('mweb.podDetails.hostedBy', { vars: { names: hostName } }) : '';
  const spotsTaken = podSeatsTaken(pod);
  const spotsLeft = pod.no_of_spots > 0 ? Math.max(0, pod.no_of_spots - spotsTaken) : 0;
  const spotsSuffix = pod.no_of_spots > 0 ? `/${pod.no_of_spots}` : '';
  let spotsText = `${spotsTaken}${spotsSuffix}`;
  if (spotsLeft === 1) spotsText = t('mweb.home.spotsLeftOne');
  else if (spotsLeft > 1) spotsText = t('mweb.home.spotsLeftMany', { count: spotsLeft });
  // An over pod (Previous Pods, a past pod in a club/venue list) has no seats
  // left to sell and nobody joining: the line says who actually turned up
  // (seats scanned in) and that it is completed. Same rule as the rails' split
  // (pod-phase), so a card in Previous always says it.
  const expired = podPhase(pod.pod_date_time, pod.pod_end_date_time) === 'PREVIOUS';
  const attended = pod.attendance?.attended_seats ?? 0;
  if (expired) spotsText = t('mweb.home.podCompleted');
  let joiningText = spotsTaken > 0 ? t('mweb.home.joiningNow', { count: spotsTaken }) : '';
  if (expired) joiningText = attended > 0 ? t('mweb.home.attendedCount', { count: attended }) : '';
  const dateText = formatDateTime(pod.pod_date_time) || '—';
  const priceText = isFree ? t('mweb.slots.free') : format(pod.pod_amount);
  // One spoken name for the whole card, title first (2.5.3).
  const cardLabel = [pod.pod_title, dateText, priceText, spotsText].join(', ');
  const row = layout === 'row';
  const saveButton = onToggleSave && (
    <PodSaveButton
      podId={pod.pod_id}
      saved={saved}
      saving={saving}
      label={saved ? t('mweb.home.savedPod') : t('mweb.home.savePod')}
      onToggle={onToggleSave}
    />
  );

  // The save button is a SIBLING of the card button, laid over the image
  // corner: a button nested inside role=button is unreachable (4.1.2).
  return (
    <Box
      sx={{
        position: 'relative',
        flex: '0 0 auto',
        scrollSnapAlign: 'start',
        transition: 'transform 180ms ease',
        '&:hover': { transform: 'translateY(-2px)' },
      }}
    >
      <Card
        data-testid={`pod-card-${pod.pod_id}`}
        onClick={onOpen}
        role="button"
        tabIndex={0}
        aria-label={cardLabel}
        onKeyDown={(event) => {
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            onOpen();
          }
        }}
        sx={{
          // Never wider than its column: a list narrower than the card (the
          // profile's Joined Pods on a small phone) shrinks it instead of
          // pushing it past the screen edge. A rail's wrapper never shrinks
          // (flex 0 0 auto), so rail cards keep the full width.
          width: row ? ROW_WIDTH : CARD_WIDTH,
          maxWidth: '100%',
          height: row ? ROW_HEIGHT : CARD_HEIGHT,
          p: 1,
          gap: row ? 1.5 : 0,
          display: 'flex',
          flexDirection: row ? 'row' : 'column',
          cursor: 'pointer',
        }}
      >
        <Box
          sx={{
            position: 'relative',
            flex: row ? '0 0 42%' : 1,
            minHeight: 0,
            borderRadius: '18px',
            overflow: 'hidden',
            bgcolor: 'action.hover',
          }}
        >
          <PodCardMedia media={pod.pod_images_and_videos?.[0]} title={pod.pod_title} />
          <PodDatePill text={dateText} />
          {categoryLabel && <PodCategoryPill label={categoryLabel} />}
          {/* In a row the card's top-right corner is its text (the price), so the button sits on the photo, as the mockup draws it. */}
          {row && saveButton}
        </Box>
        <Box sx={row ? { flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', justifyContent: 'center' } : { display: 'contents' }}>
        <PodCardInfo
          title={pod.pod_title}
          price={priceText}
          joiningText={joiningText}
          spotsText={spotsText}
          expired={expired}
          subText={[hostText, placeText].filter(Boolean).join(' · ')}
          locality={pod.locality}
          testIdPrefix={`pod-card-${pod.pod_id}`}
        />
        </Box>
      </Card>
      {!row && saveButton}
    </Box>
  );
}
