import { useState } from 'react';
import { useMutation } from '@apollo/client/react';
import { Dialog, DialogContent, DialogTitle } from '@mui/material';
import { notifySuccess } from '@duncit/dialogs';
import { useTranslation } from '@duncit/shell';
import { parseApiError } from '@duncit/utils';
import { BannerForm, toBannerInput, toBannerValues, type BannerValues } from './banner-form';
import { CREATE_WEBSITE_BANNER, UPDATE_WEBSITE_BANNER, type BannerKind, type BannerRow, type BannerSite } from './queries';

interface Props {
  kind: BannerKind;
  /** The banner being edited, 'new' for a new one, null when closed. */
  editing: BannerRow | 'new' | null;
  allSites: readonly BannerSite[];
  onClose: () => void;
  onSaved: () => void;
}

const F = 'websiteApp.banners.form';

/** Makes or edits one banner. The server checks the same rules again, and which links may be opened. */
export default function BannerDialog({ kind, editing, allSites, onClose, onSaved }: Readonly<Props>) {
  const { t } = useTranslation();
  const [create, created] = useMutation(CREATE_WEBSITE_BANNER);
  const [update, updated] = useMutation(UPDATE_WEBSITE_BANNER);
  const [error, setError] = useState<string | null>(null);
  const row = editing === 'new' ? null : editing;
  const strip = kind === 'STRIP';
  const title = row ? t(strip ? `${F}.editStripTitle` : `${F}.editPageTitle`) : t(strip ? `${F}.newStripTitle` : `${F}.newPageTitle`);

  const close = () => {
    setError(null);
    onClose();
  };

  const submit = async (values: BannerValues) => {
    setError(null);
    const input = toBannerInput(values);
    try {
      if (row) await update({ variables: { id: row.id, input } });
      else await create({ variables: { input } });
      notifySuccess(t('websiteApp.banners.saved'));
      close();
      onSaved();
    } catch (error_) {
      setError(parseApiError(error_, t('websiteApp.banners.saveFailed')));
    }
  };

  return (
    <Dialog open={editing !== null} onClose={close} fullWidth maxWidth="md" aria-labelledby="website-banner-dialog-title">
      <DialogTitle id="website-banner-dialog-title">{title}</DialogTitle>
      <DialogContent dividers>
        {editing !== null && (
          <BannerForm
            key={row?.id ?? 'new'}
            initialValues={toBannerValues(kind, row)}
            allSites={allSites}
            submitting={created.loading || updated.loading}
            errorMessage={error}
            onSubmit={submit}
            onCancel={close}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}
