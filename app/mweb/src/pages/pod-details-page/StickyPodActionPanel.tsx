import { useState } from 'react';
import { Box } from '@mui/material';
import { dock, spacing } from '@duncit/auth-tokens';
import { FLOATING_BAR_BOTTOM, floatingSurfaceSx } from '@duncit/ui/floating-bar';
import { podPhase } from '@duncit/utils';
import { APP_SHELL_MAX_WIDTH } from '../../app/appLayout';
import ConfirmDialog from '../../components/ConfirmDialog';
import { useTranslation } from '../../i18n/useTranslation';
import PodActionPanel, { type PodActionPanelProps } from './PodActionPanel';

/** The booking bar, floating right above the bottom nav: price or state on
 * the left and the one action on the right. A pod that has
 * already started asks "still want to join?" before Join / Book goes ahead.
 * Native twin: details/PodBookingBar (+ PodDetailsOverlays for the ask). */
export default function StickyPodActionPanel(props: Readonly<PodActionPanelProps>) {
  const { t } = useTranslation();
  const [pendingBook, setPendingBook] = useState<(() => void) | null>(null);
  const ongoing = podPhase(props.pod?.pod_date_time, props.pod?.pod_end_date_time) === 'ONGOING';
  // The setter takes an updater, so the handler is wrapped to be stored as-is.
  const askFirst = (book: () => void) => (ongoing ? () => setPendingBook(() => book) : book);
  const confirmBook = () => {
    const book = pendingBook;
    setPendingBook(null);
    book?.();
  };
  return (
    <Box
      data-testid="sticky-pod-action-panel"
      sx={{
        position: 'fixed',
        left: 0,
        right: 0,
        bottom: FLOATING_BAR_BOTTOM,
        zIndex: (theme) => theme.zIndex.appBar + 1,
        px: `${dock.inset}px`,
        pointerEvents: 'none',
      }}
    >
      {/* The whole bar, not just the Book button: which control sits here depends
          on whether the viewer is the host, already in, backing out or still
          deciding, and the tour describes the bar's job either way. */}
      <Box
        data-tour="pod-book"
        sx={[
          floatingSurfaceSx,
          { maxWidth: APP_SHELL_MAX_WIDTH, mx: 'auto', minHeight: dock.height, boxSizing: 'border-box', p: `${spacing.md}px`, pointerEvents: 'auto' },
        ]}
      >
        <PodActionPanel
          {...props}
          onJoinFree={askFirst(props.onJoinFree)}
          onPaidCheckout={askFirst(props.onPaidCheckout)}
        />
      </Box>
      <ConfirmDialog
        open={pendingBook !== null}
        title={t('mweb.podDetails.ongoingJoinTitle')}
        message={t('mweb.podDetails.ongoingJoinBody')}
        confirmLabel={t('mweb.podDetails.ongoingJoinConfirm')}
        onConfirm={confirmBook}
        onClose={() => setPendingBook(null)}
        testId="ongoing-join-dialog"
      />
    </Box>
  );
}
