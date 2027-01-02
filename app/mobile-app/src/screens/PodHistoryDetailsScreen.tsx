import { useState, type ReactNode } from 'react';
import { Linking } from 'react-native';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Text } from 'tamagui';
import { spacing } from '@duncit/auth-tokens';
import { isBackoutMaxed } from '@duncit/utils';

import { PodHistoryDetails, PodHistoryDialogs } from '@/components/pod-history';
import { StackScreen } from '@/components/StackScreen';
import { STATE_PAD } from '@/components/ui-standard';
import { useDetailNav } from '@/hooks/useDetailNav';
import {
  usePodBackout,
  usePodBackoutAttempts,
  usePodBackoutDeduction,
  usePodHistory,
  usePodHistoryCancelSpot,
  usePodInvoice,
  usePodRejoin,
  usePodTicket,
} from '@/hooks/usePodHistory';
import { useProductOrders } from '@/hooks/useProductOrders';
import { useTranslation } from '@/hooks/useTranslation';
import type { RootStackParamList } from '@/navigation/types';
import { toErrorMessage } from '@/utils/errors';
import { podHistoryGate, refundLabel } from '@/utils/pod-history';
import { RefreshScrollView } from '@/components/PullToRefresh';
import { TipsLoader } from '@/components/TipsLoader';
import { useLegalUrls } from '@/hooks/useLegalUrls';

const CONTENT = { padding: spacing.screen, paddingBottom: 32 };
/** Pod History details — status, actions (pod details, backout, refund, invoice,
 * support), terms links and timeline. RN twin of mWeb's PodHistoryDetailsPage. */
export function PodHistoryDetailsScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { openPod } = useDetailNav();
  const { t } = useTranslation();
  const { termsUrl } = useLegalUrls();
  const route = useRoute<RouteProp<RootStackParamList, 'PodHistoryDetails'>>();
  const membershipId = route.params?.membershipId ?? '';
  const { items, isLoading, error, refetch } = usePodHistory();
  const { backout, busy: backingOut } = usePodBackout();
  const { rejoin, busy: rejoining } = usePodRejoin();
  const { download, busy: invoiceBusy } = usePodInvoice();
  const { download: downloadTicketPdf, busy: ticketBusy } = usePodTicket();
  const deductionPct = usePodBackoutDeduction();
  const [backoutOpen, setBackoutOpen] = useState(false);
  const [rejoinOpen, setRejoinOpen] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const selected = items.find((item) => item.id === membershipId) ?? null;
  const { orders: productOrders, isLoading: ordersLoading } = useProductOrders(selected?.pod?.id);
  // Attempts left, from the state the backout mutation itself guards on — the
  // button was offered on a pod that had none, and every press of it failed.
  const { state: backoutAttempts, refetch: refetchAttempts } = usePodBackoutAttempts(
    selected?.pod?.id,
  );
  const backoutMaxed = isBackoutMaxed(backoutAttempts);
  // Both reads, every time — a backout changes the booking AND the attempts;
  // refetching only the memberships froze the attempt counter beside them.
  const refresh = async () => {
    await Promise.all([refetch(), refetchAttempts()]).catch(() => undefined);
  };
  const cancelSpot = usePodHistoryCancelSpot(
    selected?.pod?.id,
    setNotice,
    refresh,
    backoutAttempts,
  );

  const confirmBackout = async (seats?: number) => {
    if (!selected?.pod?.id) return;
    try {
      await backout(selected.pod.id, seats);
      setNotice(t('mweb.podHistory.backoutRecorded'));
      setBackoutOpen(false);
    } catch (backoutError) {
      setNotice(toErrorMessage(backoutError));
    }
    // Either way: a refusal is decided against server-side state (the attempt
    // limit), so the screen re-reads rather than keeping the copy it guessed on.
    await refresh();
  };

  const confirmRejoin = async () => {
    /* istanbul ignore next -- the rejoin button is hidden without a pod id */
    if (!selected?.pod?.id) return;
    try {
      await rejoin(selected.pod.id);
      setNotice(t('mweb.podHistory.rejoinedSuccess'));
      setRejoinOpen(false);
      await refresh();
    } catch (rejoinError) {
      setNotice(toErrorMessage(rejoinError));
    }
  };

  const downloadInvoice = async () => {
    /* istanbul ignore next -- the invoice button is disabled without a payment id */
    if (!selected?.payment_id) return;
    try {
      await download(selected.payment_id);
    } catch (invoiceError) {
      setNotice(toErrorMessage(invoiceError));
    }
  };

  const downloadTicket = async () => {
    /* istanbul ignore next -- the ticket button is disabled without a pod id */
    if (!selected?.pod?.id) return;
    try {
      await downloadTicketPdf(selected.pod.id);
    } catch (ticketError) {
      setNotice(toErrorMessage(ticketError));
    }
  };

  let body: ReactNode;
  if (isLoading && items.length === 0) {
    body = <TipsLoader testID="pod-history-details-loading" />;
  } else if (error) {
    body = (
      <Text role="alert" testID="pod-history-details-error" {...STATE_PAD} color="$danger">
        {toErrorMessage(error)}
      </Text>
    );
  } else if (selected) {
    // Rating and photos are offered only for a pod that still exists, so both have its id.
    const podId = selected.pod?.id ?? '';
    body = (
      <RefreshScrollView flex={1} contentContainerStyle={CONTENT}>
        <PodHistoryDetails
          item={selected}
          backoutMaxed={backoutMaxed}
          backingOut={backingOut}
          rejoining={rejoining}
          cancellingSpot={cancelSpot.busy}
          invoiceBusy={invoiceBusy}
          ticketBusy={ticketBusy}
          notice={notice}
          deductionPct={deductionPct}
          productOrders={productOrders}
          ordersLoading={ordersLoading}
          onPodDetails={() => openPod(selected.pod?.club_slug, selected.pod?.pod_id)}
          onBackout={() => setBackoutOpen(true)}
          onBackoutBlocked={() => setNotice(t('mweb.podDetails.backoutMaxed'))}
          onRejoin={() => setRejoinOpen(true)}
          onCancelSpot={cancelSpot.request}
          onRefundStatus={() =>
            setNotice(
              t('mweb.podHistory.refundStatusToast', {
                // The word the Refund button wears: from the backout REQUEST, not the
                // booking's own refund_status, which a partial backout never writes.
                vars: { status: refundLabel(podHistoryGate(selected).refundStatus, t) },
              }),
            )
          }
          onInvoice={downloadInvoice}
          onTicket={downloadTicket}
          onSupport={() =>
            navigation.navigate('SupportTickets', {
              podId: selected.pod?.id,
              podTitle: selected.pod?.pod_title,
            })
          }
          onBackoutTerms={() => navigation.navigate('Policy', { slug: 'backout-terms' })}
          onGeneralTerms={() => Linking.openURL(termsUrl)}
          onRate={() => navigation.navigate('PodFeedback', { podId })}
          onPhotos={() => navigation.navigate('PodMedia', { podId })}
        />
      </RefreshScrollView>
    );
  } else {
    body = (
      <Text testID="pod-history-details-missing" {...STATE_PAD} color="$muted">
        {t('mweb.podHistory.notFound')}
      </Text>
    );
  }

  return (
    <StackScreen title={t('mweb.podHistory.bookingTitle')} testID="pod-history-details-screen">
      {body}
      <PodHistoryDialogs
        backoutOpen={backoutOpen}
        rejoinOpen={rejoinOpen}
        backingOut={backingOut}
        rejoining={rejoining}
        mySeats={selected?.seats ?? 1}
        onCloseBackout={() => setBackoutOpen(false)}
        onCloseRejoin={() => setRejoinOpen(false)}
        onConfirmBackout={confirmBackout}
        onConfirmRejoin={confirmRejoin}
        onViewBackoutTerms={() => {
          setBackoutOpen(false);
          navigation.navigate('Policy', { slug: 'backout-terms' });
        }}
        cancelSpot={cancelSpot}
      />
    </StackScreen>
  );
}
