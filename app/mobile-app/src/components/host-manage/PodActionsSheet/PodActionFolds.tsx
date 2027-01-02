import { useState } from 'react';
import { YStack } from 'tamagui';

import { Accordion } from '@/components/details/Accordion';
import { ActionRow } from '@/components/host-manage/ActionRow';
import { GatedActionRow } from '@/components/host-manage/GatedActionRow';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';

import { PodLinkRows } from './PodLinkRows';
import type { PodActionsSheetProps } from './types';

/**
 * The pod's links and the rarer actions, each behind one row that says what is
 * inside. It sits inside the dialog, so both folds start shut every time the
 * sheet is opened.
 */
export function PodActionFolds({
  venueRejected,
  canAmend,
  onHostAgain,
  onClubAdmin,
  onRequestChange,
  onCancel,
  onOpenPodMedia,
  onSharePodMedia,
  onCopyPodMedia,
  onOpenFeedback,
  onShareFeedback,
  onCopyFeedback,
}: Readonly<PodActionsSheetProps>) {
  const { t } = useTranslation();
  const { danger, primary } = useThemeColors();
  const [linksOpen, setLinksOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);

  // Read once and passed to both closable rows (compute in the parent).
  const amendClosed = t('mweb.hostPodActions.amendClosed');
  const hostAgain = t('mweb.hostPodActions.hostAgain');
  const clubAdmin = t('mweb.podClubAdmin.menuItem');
  const requestChange = onRequestChange ? t('changeRequest.menuHost') : null;
  const cancel = t('mweb.hostManage.cancelPod');
  const moreHint = [hostAgain, clubAdmin, requestChange, cancel].filter(Boolean).join(', ');

  return (
    <>
      {/* A pod the venue refused never sold a seat: no media, no ratings. */}
      {venueRejected ? null : (
        <Accordion
          flat
          testID="pod-action-links"
          icon="ios-share"
          title={t('mweb.podMedia.uploadPodMedia')}
          hint={t('mweb.podFeedback.feedbackLink')}
          open={linksOpen}
          onToggle={() => setLinksOpen((shown) => !shown)}
        >
          <PodLinkRows
            primary={primary}
            onOpenPodMedia={onOpenPodMedia}
            onSharePodMedia={onSharePodMedia}
            onCopyPodMedia={onCopyPodMedia}
            onOpenFeedback={onOpenFeedback}
            onShareFeedback={onShareFeedback}
            onCopyFeedback={onCopyFeedback}
          />
        </Accordion>
      )}
      {venueRejected ? null : (
        <YStack height={1} marginHorizontal={16} backgroundColor="$borderColor" />
      )}
      <Accordion
        flat
        testID="pod-action-more"
        icon="more-horiz"
        title={t('mweb.createPod.moreOptions')}
        hint={moreHint}
        open={moreOpen}
        onToggle={() => setMoreOpen((shown) => !shown)}
      >
        <ActionRow
          testID="pod-action-host-again"
          icon="replay"
          label={hostAgain}
          tint={primary}
          onPress={onHostAgain}
        />
        <ActionRow
          testID="pod-action-club-admin"
          icon="support-agent"
          label={clubAdmin}
          tint={primary}
          onPress={onClubAdmin}
        />
        {/* Above Cancel on purpose: asking for a different host keeps the pod
            and everyone's seat, and it is what a host should reach for first. */}
        {onRequestChange && requestChange ? (
          <GatedActionRow
            testID="pod-action-request-change"
            icon="swap-horiz"
            label={requestChange}
            tint={primary}
            enabled={canAmend}
            reason={amendClosed}
            onPress={onRequestChange}
          />
        ) : null}
        <GatedActionRow
          testID="pod-action-cancel"
          icon="cancel"
          label={cancel}
          tint={danger}
          danger
          enabled={canAmend}
          reason={amendClosed}
          onPress={onCancel}
        />
      </Accordion>
    </>
  );
}
