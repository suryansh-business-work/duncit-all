import { useState } from 'react';
import { MaterialIcons } from '@expo/vector-icons';
import { Spinner, Text, XStack, YStack } from 'tamagui';
import { venueCancelDisabledText } from '@duncit/utils';

import { useDateFormat } from '@/hooks/useDateFormat';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import { asVenuePodRow, type StudioPod } from './studio-pods';
import { StudioPodFigures } from './StudioPodFigures';
import { StudioPodActionsSheet } from './StudioPodActionsSheet';
import { StudioPodRow } from './StudioPodRow';
import type { StudioPodsState } from './useStudioPods';
import { PRESS_STYLE } from '@duncit/buttons-native';
import { RiseItem } from '@/animations/RiseItem';
import { hitSlopFor } from '@/utils/hit-slop';

/**
 * The per-pod actions a studio may offer.
 *
 * Both studios now offer at least one — a venue owner can cancel or ask for a
 * different venue, a club admin can ask for a different club admin — so the
 * overflow sheet appears in both. `onRequestChange` is what opens it; the
 * studio supplies its own LABEL because a venue and a club admin are asking for
 * different things.
 */
export interface PodActions {
  onOpenPod?: (pod: StudioPod) => void;
  onCancelPod?: (pod: StudioPod) => void;
  onRequestChange?: (pod: StudioPod) => void;
  requestChangeLabel?: string;
  /** "Chat with host" — Venue Studio only: the booking's private thread. */
  onChat?: (pod: StudioPod) => void;
}

interface StudioPodsBodyProps extends PodActions {
  /** The rows to list — a tab's slice of `state.pods`; all of them when omitted. */
  rows?: readonly StudioPod[];
  state: StudioPodsState;
  emptyKey: string;
  scopeKey: string;
  testID: string;
}

/** Loading / error / empty / loaded — hoisted so the section itself stays a flat
 * header + body and never nests these branches (rule 26g). */
export function StudioPodsBody({
  state,
  emptyKey,
  scopeKey,
  rows = state.pods,
  testID,
  onOpenPod,
  onCancelPod,
  onRequestChange,
  requestChangeLabel,
  onChat,
}: Readonly<StudioPodsBodyProps>) {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat();
  const { primary } = useThemeColors();
  const [actionsPod, setActionsPod] = useState<StudioPod | null>(null);

  if (state.isLoading) {
    return (
      <Spinner
        role="progressbar"
        aria-label={t('mweb.a11y.loading')}
        testID={`${testID}-loading`}
        color="$primary"
      />
    );
  }

  if (state.hasError) {
    return (
      <YStack gap={10} alignItems="flex-start">
        <Text role="alert" testID={`${testID}-error`} fontSize={13} color="$danger">
          {t('mweb.studioPods.error')}
        </Text>
        <XStack
          hitSlop={hitSlopFor(36)}
          testID={`${testID}-retry`}
          tabIndex={0}
          role="button"
          aria-label={t('mweb.studioPods.retry')}
          onPress={state.refetch}
          alignItems="center"
          gap={6}
          height={36}
          paddingHorizontal={14}
          borderRadius={999}
          borderWidth={1}
          borderColor="$primary"
          pressStyle={PRESS_STYLE.control}
        >
          <MaterialIcons name="refresh" size={16} color={primary} />
          <Text fontSize={13} fontWeight="600" color="$accent">
            {t('mweb.studioPods.retry')}
          </Text>
        </XStack>
      </YStack>
    );
  }

  // The list is capped server-side while the figures count every pod, so the
  // difference is stated rather than left to look like missing data.
  const capped = state.figures.total > state.pods.length;
  // A venue owner may only pull the plug before the pod starts (shared rule).
  // The sheet SHOWS the action either way and states why it is closed — the row
  // used to hide it, so an owner never learned the reason (rule 27, mWeb twin).
  const cancelWhy = actionsPod
    ? (venueCancelDisabledText(asVenuePodRow(actionsPod), t) ?? undefined)
    : undefined;

  return (
    <YStack gap={12}>
      <StudioPodFigures
        testID={`${testID}-figures`}
        figures={state.figures}
        scopeLabelKey={scopeKey}
      />
      {rows.length === 0 ? (
        <Text testID={`${testID}-empty`} fontSize={13} color="$muted">
          {t(emptyKey)}
        </Text>
      ) : null}
      {capped ? (
        <Text testID={`${testID}-capped`} fontSize={11.5} color="$muted">
          {t('mweb.studioPods.showingLatest', { vars: { pods: state.pods.length } })}
        </Text>
      ) : null}
      {/* One list, hairlines between the rows — not a card per pod. */}
      <YStack>
        {rows.map((pod, index) => (
          <RiseItem key={pod.id} index={index}>
            <YStack borderTopWidth={index === 0 ? 0 : 1} borderColor="$borderColor">
              <StudioPodRow
                testID={`${testID}-row-${pod.id}`}
                pod={pod}
                when={formatDateTime(pod.pod_date_time)}
                currencySymbol={state.figures.currency_symbol}
                onOpen={onOpenPod ? () => onOpenPod(pod) : undefined}
                onOpenActions={
                  onCancelPod || onRequestChange || onChat ? () => setActionsPod(pod) : undefined
                }
              />
            </YStack>
          </RiseItem>
        ))}
      </YStack>
      <StudioPodActionsSheet
        pod={actionsPod}
        onClose={() => setActionsPod(null)}
        onCancel={
          onCancelPod && actionsPod
            ? () => {
                const pod = actionsPod;
                setActionsPod(null);
                onCancelPod(pod);
              }
            : undefined
        }
        cancelDisabledText={cancelWhy}
        onRequestChange={
          onRequestChange && actionsPod
            ? () => {
                const pod = actionsPod;
                setActionsPod(null);
                onRequestChange(pod);
              }
            : undefined
        }
        requestChangeLabel={requestChangeLabel}
        onChat={
          onChat && actionsPod
            ? () => {
                const pod = actionsPod;
                setActionsPod(null);
                onChat(pod);
              }
            : undefined
        }
      />
    </YStack>
  );
}
