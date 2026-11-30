import { useMemo, useRef, useState } from 'react';
import { useDateFormat, useTranslation } from '@duncit/app-settings';
import { buildSlotLabels } from '@duncit/slots';
import { useApolloClient, useMutation, useQuery } from '@apollo/client/react';
import {
  Alert,
  Box,
  Card,
  CardContent,
  Dialog,
  DialogContent,
  DialogTitle,
  Snackbar,
  Stack,
  Typography,
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import { DuncitButton } from '@duncit/buttons';
import { useApolloTableFetch } from '@duncit/table';
import {
  PodForm,
  blankPodFormValues,
  buildPodInput,
  getClubVenueIds,
  type PodFormValues,
} from '@duncit/pod-form';
import PodsTable from '../../components/PodsTable';
import {
  CREATE_PARTNER_POD,
  MY_HOST_PODS_TABLE,
  PARTNER_POD_LOOKUPS,
  type PartnerPodRow,
} from './queries';
import { PARTNER_POD_CONFIG } from './partner-pod-config';

export default function PartnerPodsPage() {
  const fmt = useDateFormat();
  const { t } = useTranslation();
  const slotLabels = useMemo(() => buildSlotLabels(t, 'shell.slots'), [t]);
  const { data, error } = useQuery<any>(PARTNER_POD_LOOKUPS, { fetchPolicy: 'cache-and-network' });
  const client = useApolloClient();
  const refetchRef = useRef<(() => void) | null>(null);
  const [createPod, createState] = useMutation<any>(CREATE_PARTNER_POD);
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [opError, setOpError] = useState<string | null>(null);
  const clubs = data?.clubs ?? [];
  const venues = (data?.myVenues ?? []).filter((venue: any) => venue.status === 'APPROVED' && venue.is_active);
  const products = data?.availablePodProducts ?? [];
  const approvedHost = data?.myHost?.status === 'APPROVED';
  const clubName = (id: string) => clubs.find((club: any) => club.id === id)?.club_name ?? 'Club';
  const venueName = (id?: string | null) => venues.find((venue: any) => venue.id === id)?.venue_name ?? 'Venue';

  const fetchRows = useApolloTableFetch<PartnerPodRow>(client, MY_HOST_PODS_TABLE, 'myHostPodsTable');

  const submit = async (values: PodFormValues, options: { draft: boolean }) => {
    setOpError(null);
    try {
      await createPod({ variables: { input: buildPodInput(values, { draft: options.draft, config: PARTNER_POD_CONFIG }) } });
      setOpen(false);
      setMessage(options.draft ? 'Pod draft saved.' : 'Pod created.');
      refetchRef.current?.();
    } catch (submitError: any) {
      setOpError(submitError.message);
    }
  };

  return (
    <Stack spacing={2.5}>
      <Box sx={{ p: 2.25, borderRadius: 2, color: '#fff', background: 'linear-gradient(145deg, #15111c 0%, #2a1926 55%, #111827 100%)' }}>
        <Stack
          direction={{ xs: 'column', sm: 'row' }}
          spacing={2}
          sx={{
            justifyContent: "space-between",
            alignItems: { xs: 'flex-start', sm: 'center' }
          }}>
          <Box>
            <Typography variant="overline" sx={{ color: 'rgba(255,255,255,0.68)', fontWeight: 900 }}>{t('partners.podsPage.partnerPods')}</Typography>
            <Typography variant="h4" component="h1" sx={{
              fontWeight: 950
            }}>{t('partners.podsPage.createAndManagePods')}</Typography>
            <Typography variant="body2" sx={{ color: 'rgba(255,255,255,0.72)', mt: 0.75 }}>{t('partners.podsPage.useTheSamePodSetupFlow')}</Typography>
          </Box>
          <DuncitButton variant="contained" startIcon={<AddIcon />} disabled={!approvedHost} onClick={() => setOpen(true)} sx={{ bgcolor: '#fff', color: '#15111c', '&:hover': { bgcolor: 'rgba(255,255,255,0.9)' } }}>{t('partners.podsPage.addPod')}</DuncitButton>
        </Stack>
      </Box>
      {!approvedHost && <Alert severity="info">{t('partners.podsPage.yourHostApplicationMustBeApproved')}</Alert>}
      {error && <Alert severity="error">{error.message}</Alert>}
      <Card variant="outlined" sx={{ borderRadius: 2 }}>
        <CardContent>
          <PodsTable<PartnerPodRow>
            tableId="partners-app-partner-pods"
            fetchRows={fetchRows}
            refetchRef={refetchRef}
            clubName={clubName}
            venueName={venueName}
            emptyText={t('partners.common.noPodsCreatedFromYourPartner')}
          />
        </CardContent>
      </Card>
      <Dialog open={open} onClose={() => setOpen(false)} fullWidth maxWidth="md">
        <DialogTitle>{t('partners.common.newPod')}</DialogTitle>
        <DialogContent dividers>
          <Alert severity="info" sx={{ mb: 1.5 }}>{t('partners.podsPage.yourApprovedHostProfileIsAdded')}</Alert>
          <PodForm
            initialValues={blankPodFormValues}
            config={PARTNER_POD_CONFIG}
            clubs={clubs}
            venues={venues}
            // `myVenues` is what this host owns, so every slot here books instantly.
            ownVenueIds={venues.map((venue: { id: string }) => venue.id)}
            // The author is the pod's host: the venue quote uses their own pricing switches.
            quoteHostUserId={data?.myHost?.user_id ?? null}
            products={products}
            getClubVenueIds={getClubVenueIds}
            busy={createState.loading}
            error={opError}
            onCancel={() => setOpen(false)}
            onSubmit={submit}
            dateFormatter={fmt}
            slotLabels={slotLabels}
          />
        </DialogContent>
      </Dialog>
      <Snackbar open={!!message} autoHideDuration={2500} message={message ?? ''} onClose={() => setMessage(null)} />
    </Stack>
  );
}
