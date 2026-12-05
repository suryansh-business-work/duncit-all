import { useId } from 'react';
import { useMutation } from '@apollo/client/react';
import { Alert, Dialog, DialogContent, DialogTitle, Stack } from '@mui/material';
import { notify } from '@duncit/dialogs';
import { fireAndForget, logs } from '@duncit/logs';
import { parseApiError } from '@duncit/utils';
import { useTranslation } from '@duncit/app-settings';
import MediaAssetForm, { blankMediaAssetValues, mediaAssetValuesOf, toAddMediaInput, toUpdateMediaInput, type MediaAssetFormValues } from './media-asset-form';
import { ADD_MEDIA_ASSET, UPDATE_MEDIA_ASSET, type MediaAsset, type MediaAssetKind, type MediaFolder } from './queries';

interface Props {
  open: boolean;
  /** The image being edited; null adds a new one. */
  asset: MediaAsset | null;
  /** The kind a new file starts as — the tab it was added from. */
  defaultKind: MediaAssetKind;
  /** The library folder a new file is filed in; null for the top of the library. */
  folder?: Pick<MediaFolder, 'id' | 'name' | 'storage'> | null;
  /** A new file's starting values, e.g. a Google Drive file picked from a Drive folder. */
  prefill?: Partial<MediaAssetFormValues> | null;
  onClose: () => void;
  onSaved: (asset: MediaAsset) => void;
}

/** Add an image to the Media Library, or rename, re-file or re-tag one. */
export default function MediaAssetDialog({ open, asset, defaultKind, folder = null, prefill = null, onClose, onSaved }: Readonly<Props>) {
  const { t } = useTranslation();
  const titleId = useId();
  const [add, adding] = useMutation<{ addMediaAsset: MediaAsset }>(ADD_MEDIA_ASSET);
  const [update, updating] = useMutation<{ updateMediaAsset: MediaAsset }>(UPDATE_MEDIA_ASSET);
  const busy = adding.loading || updating.loading;
  const error = adding.error ?? updating.error;

  const close = () => {
    adding.reset();
    updating.reset();
    onClose();
  };

  const save = async (values: MediaAssetFormValues) => {
    try {
      const saved = asset
        ? (await update({ variables: { id: asset.id, input: toUpdateMediaInput(values) } })).data?.updateMediaAsset
        : (await add({ variables: { input: toAddMediaInput(values, folder?.id ?? null) } })).data?.addMediaAsset;
      if (!saved) return;
      notify(t(asset ? 'marketing.mediaLibrary.saved' : 'marketing.mediaLibrary.added', { vars: { name: saved.name } }), 'success');
      onSaved(saved);
      close();
    } catch {
      // The mutation's error is shown in the dialog, where the person can fix the field and try again.
    }
  };

  return (
    <Dialog open={open} onClose={busy ? undefined : close} fullWidth maxWidth="sm" aria-labelledby={titleId}>
      <DialogTitle id={titleId}>{asset ? t('marketing.mediaLibrary.editTitle') : t('marketing.mediaLibrary.addTitle')}</DialogTitle>
      <DialogContent dividers>
        <Stack spacing={2}>
          {error && (
            <Alert severity="error" role="alert" data-testid="media-asset-error">
              {parseApiError(error)}
            </Alert>
          )}
          {open && (
            <MediaAssetForm
              key={asset?.id ?? 'new'}
              mode={asset ? 'edit' : 'add'}
              folderName={folder?.name ?? ''}
              defaultValues={asset ? mediaAssetValuesOf(asset) : { ...blankMediaAssetValues(defaultKind, folder?.storage ?? 'AUTO'), ...prefill }}
              busy={busy}
              onSubmit={(values) => fireAndForget(save(values), logs.portal.marketing, 'media-library', 'saveMediaAsset')}
              onCancel={close}
            />
          )}
        </Stack>
      </DialogContent>
    </Dialog>
  );
}
