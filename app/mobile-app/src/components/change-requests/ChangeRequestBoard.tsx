import { useState } from 'react';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Spinner, YStack } from 'tamagui';
import type { PodChangeRole, PodChangeRow } from '@duncit/utils';

import { ConfirmDialog } from '@/components/ConfirmDialog';
import { NoticeCard } from '@/components/attendance/NoticeCard';
import { LoadErrorNotice } from '@/components/club-admin/LoadErrorNotice';
import { BoardList } from '@/components/change-requests/BoardList';
import { VenueTakeoverSheet } from '@/components/change-requests/VenueTakeoverSheet';
import { useDateFormat } from '@/hooks/useDateFormat';
import { useTranslation } from '@/hooks/useTranslation';
import { usePodChangeRequests } from '@/hooks/usePodChangeRequests';
import type { RootStackParamList } from '@/navigation/types';

interface Props {
  /** Narrow to one studio's role. Omitted, every role is listed — which is what
   * the standalone Change Requests screen wants. */
  role?: PodChangeRole;
  testID?: string;
}

/**
 * The Change Requests section — the Tamagui twin of `ChangeRequestBoard` in
 * `@duncit/pod-change-requests` (rule 27).
 *
 * Two lists over ONE query, same as mWeb: what Duncit is asking of you above
 * what you asked of Duncit. Passing is confirmed, approving is not — approving
 * is what the person came here to do, and it takes something ON rather than
 * giving it up.
 */
export function ChangeRequestBoard({ role, testID = 'change-requests' }: Readonly<Props>) {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat();
  const state = usePodChangeRequests();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const [passing, setPassing] = useState<PodChangeRow | null>(null);
  const [withdrawing, setWithdrawing] = useState<PodChangeRow | null>(null);
  // A venue takes a pod over with a time and a price, not a bare "approve".
  const [takingOver, setTakingOver] = useState<PodChangeRow | null>(null);
  const takeoverVenueId = takingOver?.offer?.venue_id ?? '';

  const byRole = (rows: readonly PodChangeRow[]) =>
    role ? rows.filter((row) => row.role === role) : [...rows];

  if (state.failed) {
    return (
      <LoadErrorNotice
        testID={`${testID}-error`}
        onRetry={() => {
          state.reload().catch(() => undefined);
        }}
      />
    );
  }

  return (
    <YStack testID={testID} gap={20}>
      {state.feedback ? (
        <NoticeCard
          testID={`${testID}-feedback`}
          tone={state.feedback.ok ? 'success' : 'danger'}
          title={state.feedback.text}
        />
      ) : null}

      <BoardList
        testID={`${testID}-incoming`}
        title={t('changeRequest.incomingTitle')}
        subtitle={t('changeRequest.incomingSubtitle')}
        emptyText={t('changeRequest.incomingEmpty')}
        rows={byRole(state.board.incoming)}
        busy={state.busy || state.isLoading}
        when={formatDateTime}
        filedOn={formatDateTime}
        onApprove={(row) => {
          if (row.role === 'VENUE' && row.offer?.venue_id) {
            setTakingOver(row);
            return;
          }
          state.respond(row.id, 'APPROVE', '', t('changeRequest.approved')).catch(() => undefined);
        }}
        onPass={setPassing}
        onOpen={({ pod }) =>
          navigation.navigate('PodDetails', { clubSlug: pod.club_slug, podSlug: pod.pod_slug })
        }
      />

      <BoardList
        testID={`${testID}-mine`}
        title={t('changeRequest.mineTitle')}
        emptyText={t('changeRequest.mineEmpty')}
        rows={byRole(state.board.mine)}
        busy={state.busy || state.isLoading}
        when={formatDateTime}
        filedOn={formatDateTime}
        onWithdraw={setWithdrawing}
      />

      <ConfirmDialog
        open={!!passing}
        testID={`${testID}-pass-confirm`}
        title={t('changeRequest.passTitle')}
        message={t('changeRequest.passBody')}
        confirmLabel={t('changeRequest.pass')}
        cancelLabel={t('changeRequest.cancelCta')}
        onCancel={() => setPassing(null)}
        onConfirm={() => {
          const row = passing;
          setPassing(null);
          if (row) {
            state.respond(row.id, 'PASS', '', t('changeRequest.passed')).catch(() => undefined);
          }
        }}
      />

      <ConfirmDialog
        open={!!withdrawing}
        testID={`${testID}-withdraw-confirm`}
        title={t('changeRequest.withdrawTitle')}
        message={t('changeRequest.withdrawBody')}
        confirmLabel={t('changeRequest.withdraw')}
        cancelLabel={t('changeRequest.cancelCta')}
        destructive
        outline
        onCancel={() => setWithdrawing(null)}
        onConfirm={() => {
          const row = withdrawing;
          setWithdrawing(null);
          if (row) {
            state.withdraw(row.id, t('changeRequest.withdrawn')).catch(() => undefined);
          }
        }}
      />

      {takingOver && takeoverVenueId ? (
        <VenueTakeoverSheet
          row={takingOver}
          venueId={takeoverVenueId}
          busy={state.busy}
          priceOf={state.priceTakeover}
          onClose={() => setTakingOver(null)}
          onApprove={(window) => {
            const row = takingOver;
            state
              .respond(row.id, 'APPROVE', '', t('changeRequest.approved'), window)
              .then((ok) => ok && setTakingOver(null))
              .catch(() => undefined);
          }}
        />
      ) : null}

      {state.isLoading ? (
        <Spinner
          role="progressbar"
          aria-label={t('mweb.a11y.loading')}
          testID={`${testID}-loading`}
          size="small"
          color="$primary"
        />
      ) : null}
    </YStack>
  );
}
