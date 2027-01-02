import { useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { useMutation, useQuery } from '@apollo/client/react';
import { cancelSpotErrorKey, firstGraphQLError, isBackoutMaxed, isFreeSpotCancelMaxed } from '@duncit/utils';
import { Alert, CircularProgress, Stack } from '@mui/material';
import BackoutConfirmDialog from '../pod-details-page/BackoutConfirmDialog';
import CancelSpotDialog from '../pod-details-page/CancelSpotDialog';
import RejoinConfirmDialog from './RejoinConfirmDialog';
import { notify } from '../../components/notify';
import { parseApiError } from '../../utils/parseApiError';
import { useTranslation } from '../../i18n/useTranslation';
import PodHistoryDetails from './PodHistoryDetails';
import PageHeader from '../../components/PageHeader';
import {
  BACKOUT_POD_HISTORY,
  CANCEL_FREE_SPOT_HISTORY,
  MY_POD_MEMBERSHIPS,
  POD_HISTORY_BACKOUT_STATE,
  REJOIN_POD,
  type PodHistoryItem,
} from './queries';
import { RISE_CHILDREN_SX } from '../../components/motion/riseChildren';

export default function PodHistoryDetailsPage() {
  const { membershipId = '' } = useParams();
  const navigate = useNavigate();
  const { t } = useTranslation();
  const [backoutOpen, setBackoutOpen] = useState(false);
  const [rejoinOpen, setRejoinOpen] = useState(false);
  const [cancelSpotOpen, setCancelSpotOpen] = useState(false);
  const { data, loading, error, refetch } = useQuery<{
    myPodMemberships: PodHistoryItem[];
  }>(MY_POD_MEMBERSHIPS, {
    fetchPolicy: 'cache-and-network',
  });
  const [backoutPod, backoutState] = useMutation<any>(BACKOUT_POD_HISTORY);
  const [rejoinPod, rejoinState] = useMutation<any>(REJOIN_POD);
  const [cancelFreeSpot, cancelSpotState] = useMutation(CANCEL_FREE_SPOT_HISTORY);
  const items = useMemo(() => data?.myPodMemberships ?? [], [data]);
  const selected = items.find((item) => item.id === membershipId) ?? null;
  // Attempts left, from the state the backout mutation itself guards on — the
  // button was offered on a pod that had none, and every press of it failed.
  const { data: stateData, refetch: refetchState } = useQuery<any>(POD_HISTORY_BACKOUT_STATE, {
    variables: { pod_doc_id: selected?.pod?.id ?? '' },
    skip: !selected?.pod?.id,
    fetchPolicy: 'cache-and-network',
  });
  const backoutMaxed = isBackoutMaxed(stateData?.podMembershipState);
  const cancelSpotMaxed = isFreeSpotCancelMaxed(stateData?.podMembershipState);

  /*
    Both reads, every time — a backout changes the booking AND the attempts.

    Refetching only the memberships left the seat count and the timeline fresh
    beside an attempt counter frozen at what it was before the request, so the
    page had to be reloaded before it agreed with itself.
  */
  const refresh = async () => {
    await Promise.all([refetch(), refetchState()]).catch(() => undefined);
  };

  const confirmBackout = async (seats?: number) => {
    if (!selected?.pod?.id) return;
    try {
      await backoutPod({
        variables: { pod_doc_id: selected.pod.id, seats: seats ?? null },
      });
      notify(t('mweb.podHistory.backoutRecorded'), 'success');
      setBackoutOpen(false);
    } catch (backoutError) {
      notify(parseApiError(backoutError), 'error');
    }
    // Either way: a refusal is decided against server-side state (the attempt
    // limit), so the page re-reads rather than keeping the copy it guessed on.
    await refresh();
  };

  // A free pod's "Cancel Spot": a refusal (checked in, pod started) is named
  // by its code, and the page re-reads either way.
  const confirmCancelSpot = async () => {
    if (!selected?.pod?.id) return;
    try {
      await cancelFreeSpot({ variables: { pod_doc_id: selected.pod.id } });
      notify(t('mweb.podDetails.spotCancelledSnack'), 'success');
    } catch (cancelError) {
      const code = firstGraphQLError(cancelError)?.extensions?.code;
      notify(t(cancelSpotErrorKey(typeof code === 'string' ? code : null)), 'error');
    }
    setCancelSpotOpen(false);
    await refresh();
  };

  const confirmRejoin = async () => {
    if (!selected?.pod?.id) return;
    try {
      await rejoinPod({ variables: { pod_doc_id: selected.pod.id } });
      notify(t('mweb.podHistory.rejoinedSuccess'), 'success');
      setRejoinOpen(false);
      await refresh();
    } catch (rejoinError) {
      notify(parseApiError(rejoinError), 'error');
    }
  };

  if (loading && items.length === 0)
    return (
      <Stack
        data-testid="pod-history-details-loading"
        sx={{
          alignItems: 'center',
          p: 6,
        }}
      >
        <CircularProgress aria-label={t('mweb.a11y.loading')} />
      </Stack>
    );
  if (error)
    return (
      <Alert severity="error" data-testid="pod-history-details-error">
        {parseApiError(error)}
      </Alert>
    );
  if (!selected)
    return (
      <Alert severity="warning" data-testid="pod-history-details-missing">
        {t('mweb.podHistory.notFound')}
      </Alert>
    );

  return (
    <Stack spacing={2} data-testid="pod-history-details-page" sx={{ maxWidth: 760, mx: 'auto', ...RISE_CHILDREN_SX }}>
      <PageHeader testId="pod-history-details" title={t('mweb.podHistory.bookingTitle')} onBack={() => navigate('/pod-history')} />
      <PodHistoryDetails
        item={selected}
        backoutMaxed={backoutMaxed}
        cancelSpotMaxed={cancelSpotMaxed}
        backingOut={backoutState.loading}
        rejoining={rejoinState.loading}
        cancellingSpot={cancelSpotState.loading}
        onBackout={() => setBackoutOpen(true)}
        onRejoin={() => setRejoinOpen(true)}
        onCancelSpot={() => setCancelSpotOpen(true)}
      />
      <BackoutConfirmDialog
        open={backoutOpen}
        onClose={() => setBackoutOpen(false)}
        busy={backoutState.loading}
        mySeats={selected?.seats ?? 1}
        onConfirm={confirmBackout}
      />
      <CancelSpotDialog
        open={cancelSpotOpen}
        onClose={() => setCancelSpotOpen(false)}
        busy={cancelSpotState.loading}
        onConfirm={confirmCancelSpot}
        cancels={stateData?.podMembershipState}
      />
      <RejoinConfirmDialog
        open={rejoinOpen}
        onClose={() => setRejoinOpen(false)}
        busy={rejoinState.loading}
        onConfirm={confirmRejoin}
      />
    </Stack>
  );
}
