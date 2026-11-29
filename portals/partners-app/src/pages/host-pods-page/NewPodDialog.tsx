import { useMemo, useState } from 'react';
import { useDateFormat, useTranslation } from '@duncit/app-settings';
import { buildSlotLabels } from '@duncit/slots';
import { Alert, Dialog, DialogContent, DialogTitle } from '@mui/material';
import {
  PodForm,
  blankPodFormValues,
  getClubVenueIds,
  useMediaPickerBridge,
  type PodFormValues,
} from '@duncit/pod-form';
import MediaPickerDialog from '../../components/MediaPickerDialog';
import { PARTNER_POD_CONFIG } from '../pods-page/partner-pod-config';

interface Props {
  open: boolean;
  clubs: any[];
  venues: any[];
  products: any[];
  /** The signed-in host — the pod's host, so the venue quote is priced with their own pricing switches. */
  hostUserId?: string | null;
  busy: boolean;
  onClose: () => void;
  onSubmit: (values: PodFormValues, options: { draft: boolean }) => Promise<void>;
}

/** The same pod setup flow the admin panel uses — the host's approved profile
 * is attached as the pod host server-side. */
export default function NewPodDialog({
  open,
  clubs,
  venues,
  products,
  hostUserId = null,
  busy,
  onClose,
  onSubmit,
}: Readonly<Props>) {
  const fmt = useDateFormat();
  const { t } = useTranslation();
  const slotLabels = useMemo(() => buildSlotLabels(t, 'shell.slots'), [t]);
  const picker = useMediaPickerBridge();
  const [error, setError] = useState<string | null>(null);

  const submit = async (values: PodFormValues, options: { draft: boolean }) => {
    setError(null);
    try {
      await onSubmit(values, options);
    } catch (submitError: any) {
      setError(submitError.message);
    }
  };

  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="md" data-testid="host-new-pod-dialog">
      <DialogTitle>{t('partners.common.newPod')}</DialogTitle>
      <DialogContent dividers>
        <Alert severity="info" sx={{ mb: 1.5 }}>
          {t('partners.podsPage.yourApprovedHostProfileIsAdded')}
        </Alert>
        <PodForm
          initialValues={blankPodFormValues}
          config={PARTNER_POD_CONFIG}
          clubs={clubs}
          venues={venues}
          // `myVenues` is what this host owns, so every slot here books instantly.
          ownVenueIds={venues.map((venue) => venue.id)}
          quoteHostUserId={hostUserId}
          products={products}
          getClubVenueIds={getClubVenueIds}
          busy={busy}
          error={error}
          onCancel={onClose}
          onSubmit={submit}
          onPickImage={picker.pickImage}
          onPickVideo={picker.pickVideo}
          dateFormatter={fmt}
          slotLabels={slotLabels}
        />
      </DialogContent>
      <MediaPickerDialog
        open={picker.pickerOpen}
        onClose={() => picker.settlePicker(null)}
        onPicked={(url) => picker.settlePicker(url)}
        folder="/pods/media"
        title={picker.title}
        seedQuery={picker.seedQuery}
        accept={picker.accept}
      />
    </Dialog>
  );
}
