import { useId } from 'react';
import { useMutation } from '@apollo/client/react';
import { Alert, Dialog, DialogContent, DialogTitle, Stack } from '@mui/material';
import { notify } from '@duncit/dialogs';
import { fireAndForget, logs } from '@duncit/logs';
import { parseApiError } from '@duncit/utils';
import { useTranslation } from '@duncit/app-settings';
import BannerForm, { bannerValuesOf, toBannerUpdate, type BannerFormValues } from '../banner-form';
import { UPDATE_POD_BANNER, type PodBanner } from '../queries';

interface Props {
  open: boolean;
  banner: PodBanner;
  onClose: () => void;
}

/** Change a template banner's choices; the server draws it again from the pod as it is now. */
export default function EditBannerDialog({ open, banner, onClose }: Readonly<Props>) {
  const { t } = useTranslation();
  const titleId = useId();
  const [update, { loading, error, reset }] = useMutation<{ updatePodBanner: PodBanner }>(UPDATE_POD_BANNER);

  const close = () => {
    reset();
    onClose();
  };

  const submit = async (values: BannerFormValues) => {
    try {
      const saved = (await update({ variables: { id: banner.id, input: toBannerUpdate(values) } })).data?.updatePodBanner;
      if (!saved) return;
      notify(t('marketing.banners.redrawn', { vars: { name: saved.name } }), 'success');
      close();
    } catch {
      // The server's reason is shown in the dialog, which keeps every choice for another try.
    }
  };

  return (
    <Dialog open={open} onClose={loading ? undefined : close} fullWidth maxWidth="md" aria-labelledby={titleId}>
      <DialogTitle id={titleId}>{t('marketing.banners.editTitle')}</DialogTitle>
      <DialogContent dividers>
        <Stack spacing={2}>
          {error && (
            <Alert severity="error" role="alert" data-testid="edit-banner-error">
              {parseApiError(error)}
            </Alert>
          )}
          {open && (
            <BannerForm
              mode="edit"
              defaultValues={bannerValuesOf(banner)}
              busy={loading}
              onSubmit={(values) => fireAndForget(submit(values), logs.portal.marketing, 'banners', 'updatePodBanner')}
              onCancel={close}
            />
          )}
        </Stack>
      </DialogContent>
    </Dialog>
  );
}
