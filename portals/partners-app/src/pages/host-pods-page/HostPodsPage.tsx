import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router';
import { useApolloClient, useMutation, useQuery } from '@apollo/client/react';
import { Alert, Card, CardContent, Snackbar, Stack, Typography } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import { DuncitButton } from '@duncit/buttons';
import { fireAndForget, logs } from '@duncit/logs';
import { useApolloTableFetch } from '@duncit/table';
import { DuncitTabs } from '@duncit/tabs';
import { HostPodActionsMenu, useHostPodActions } from '@duncit/host-pod-actions';
import { useRequestPodChange } from '@duncit/pod-change-requests';
import { changeRequestMenuKey, findStudioOption, hasVenueChat, venueChatPath, type HostPodPage } from '@duncit/utils';
import { buildPodInput, type PodFormValues } from '@duncit/pod-form';
import { useTranslation } from '@duncit/shell';
import PodsTable from '../../components/PodsTable';
import HostPodActionsBridge from '../../components/HostPodActionsBridge';
import StudioPageHeader from '../../components/studio/StudioPageHeader';
import { urlConfigs } from '../../config/url-configs';
import NewPodDialog from './NewPodDialog';
import AutosavedDraftsCard from './AutosavedDraftsCard';
import { useHostPodTabs } from './useHostPodTabs';
import { CREATE_PARTNER_POD, MY_HOST_PODS_TABLE, PARTNER_POD_LOOKUPS, type PartnerPodRow } from '../pods-page/queries';
import { PARTNER_POD_CONFIG } from '../pods-page/partner-pod-config';

/** A cancelled pod has nothing left to act on; a completed one still shares its rating link. */
const isCancelled = (pod: PartnerPodRow) => !!pod.is_deleted;

/**
 * One of the Host Studio's pod pages — Your Pods, Requested Pods or Draft Pods
 * — as a table with tabs that ask the server the same question mWeb and native
 * ask, and the same per-pod actions: scan tickets, complete, edit (or resubmit
 * a venue-rejected pod), chat with the venue, share the rating link, cancel.
 */
function HostPodsContent({ page }: Readonly<{ page: HostPodPage }>) {
  const { t } = useTranslation();
  // Each page IS a catalogue option (pods / requested / drafts): its title and hint.
  const option = findStudioOption('HOST', page);
  const { data, error } = useQuery<any>(PARTNER_POD_LOOKUPS, { fetchPolicy: 'cache-and-network' });
  const client = useApolloClient();
  const refetchRef = useRef<(() => void) | null>(null);
  const [createPod, createState] = useMutation<any>(CREATE_PARTNER_POD);
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const { tab, state, showTabs, refetchCounts } = useHostPodTabs(page);

  const clubs = data?.clubs ?? [];
  const venues = (data?.myVenues ?? []).filter((venue: any) => venue.status === 'APPROVED' && venue.is_active);
  const approvedHost = data?.myHost?.status === 'APPROVED';
  // "Create a Pod" in the sidebar links here with ?new=1: open the dialog once the
  // host is known to be approved, then drop the flag so a refresh does not reopen it.
  const [params, setParams] = useSearchParams();
  const wantsNew = params.get('new') === '1';
  useEffect(() => {
    if (!wantsNew || !approvedHost) return;
    setOpen(true);
    const next = new URLSearchParams(params);
    next.delete('new');
    setParams(next, { replace: true });
  }, [wantsNew, approvedHost, params, setParams]);
  const clubName = (id: string) => clubs.find((club: any) => club.id === id)?.club_name ?? t('partners.common.club');
  const venueName = (id?: string | null) => venues.find((venue: any) => venue.id === id)?.venue_name ?? t('partners.common.venue');

  const fetchRows = useApolloTableFetch<PartnerPodRow>(
    client,
    MY_HOST_PODS_TABLE,
    'myHostPodsTable',
    { extraVariables: { statuses: [...tab.statuses], lifecycle: tab.lifecycle } },
    [tab.key],
  );
  const changed = () => {
    refetchRef.current?.();
    fireAndForget(refetchCounts(), logs.portal['partners-app'], 'HostPodsPage', 'refetchCounts');
  };
  const { menuHandlers, dialogs } = useHostPodActions(changed);
  const change = useRequestPodChange({ onFiled: setMessage });

  const submit = async (values: PodFormValues, options: { draft: boolean }) => {
    await createPod({ variables: { input: buildPodInput(values, { draft: options.draft, config: PARTNER_POD_CONFIG }) } });
    setOpen(false);
    setMessage(t(options.draft ? 'partners.podsPage.podDraftSaved' : 'partners.podsPage.podCreated'));
    changed();
  };

  const renderActions = (pod: PartnerPodRow) => (
    <HostPodActionsMenu
      {...menuHandlers(pod)}
      podId={pod.id}
      disabled={isCancelled(pod)}
      onRequestChange={() => change.open({ podDocId: pod.id, role: 'HOST', attendeeCount: pod.pod_attendees?.length ?? 0 })}
      requestChangeLabel={t(changeRequestMenuKey('HOST'))}
      // The host's side of the venue thread lives in the apps; it opens there.
      onChatWithVenue={hasVenueChat(pod) ? () => globalThis.open(`${urlConfigs.mwebUrl}${venueChatPath(pod.id)}`, '_blank', 'noopener') : undefined}
      chatWithVenueLabel={t('mweb.venueChat.chatWithVenue')}
    />
  );
  const renderSubtitle = (pod: PartnerPodRow) =>
    pod.venue_approval_status === 'DECLINED' ? (
      <Typography variant="caption" component="div" sx={{ color: 'warning.main' }} data-testid={`host-pod-reason-${pod.id}`}>
        {pod.venue_decline_reason ? t('studioMenu.pods.declineReason', { vars: { reason: pod.venue_decline_reason } }) : t('studioMenu.pods.declineNoReason')}
      </Typography>
    ) : null;

  return (
    <Stack spacing={2.5} data-testid={`host-pods-page-${page}`}>
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} sx={{ justifyContent: 'space-between', alignItems: { sm: 'center' } }}>
        <StudioPageHeader title={t(option?.labelKey ?? 'mweb.studioOptions.yourPods')} hint={t(option?.hintKey ?? 'mweb.studioOptions.yourPodsHint')} />
        <DuncitButton variant="contained" startIcon={<AddIcon />} disabled={!approvedHost} data-testid="host-pods-new" onClick={() => setOpen(true)}>
          {t('partners.common.newPod')}
        </DuncitButton>
      </Stack>
      {!approvedHost && <Alert severity="info" data-testid="host-pods-not-approved">{t('partners.podsPage.yourHostApplicationMustBeApproved')}</Alert>}
      {error && <Alert severity="error">{error.message}</Alert>}
      {page === 'drafts' && <AutosavedDraftsCard />}
      {showTabs && <DuncitTabs {...state} idPrefix="host-pods" aria-label={t(option?.labelKey ?? '')} searchable={false} />}
      <Card variant="outlined" sx={{ borderRadius: 2 }}>
        <CardContent>
          <PodsTable<PartnerPodRow>
            key={tab.key}
            tableId={`partners-app-host-pods-${tab.key}`}
            fetchRows={fetchRows}
            refetchRef={refetchRef}
            clubName={clubName}
            venueName={venueName}
            emptyText={t(tab.emptyKey)}
            renderActions={renderActions}
            renderSubtitle={renderSubtitle}
          />
        </CardContent>
      </Card>
      <NewPodDialog
        open={open}
        clubs={clubs}
        venues={venues}
        products={data?.availablePodProducts ?? []}
        hostUserId={data?.myHost?.user_id ?? null}
        busy={createState.loading}
        onClose={() => setOpen(false)}
        onSubmit={submit}
      />
      {dialogs}
      {change.dialog}
      <Snackbar open={!!message} autoHideDuration={2500} message={message ?? ''} onClose={() => setMessage(null)} />
    </Stack>
  );
}

export default function HostPodsPage({ page = 'pods' }: Readonly<{ page?: HostPodPage }>) {
  return (
    <HostPodActionsBridge>
      <HostPodsContent page={page} />
    </HostPodActionsBridge>
  );
}
