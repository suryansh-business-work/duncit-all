import { useState } from 'react';
import { useMutation } from '@apollo/client/react';
import { Stack, Typography } from '@mui/material';
import EditNoteIcon from '@mui/icons-material/EditNote';
import { DuncitButton } from '@duncit/buttons';
import { notifyError, notifySuccess } from '@duncit/dialogs';
import { useTranslation } from '@duncit/shell';
import { parseApiError } from '@duncit/utils';
import { UPDATE_STORE_LISTING } from '../../../app-builds/store-listing/queries';
import type { ReleasePreflight } from '../../queries';
import ReleaseNotesForm from './release-notes.form';
import type { ReleaseNotesValues } from './release-notes.types';

interface Props {
  preflight: Pick<ReleasePreflight, 'app' | 'store' | 'release_notes'>;
  /** Called after a save, so the checks are read again with the new notes. */
  onSaved: () => void;
}

/**
 * Release notes are the store listing's "What's new" for this platform. They
 * are saved there, exactly as on the Store listing page, and go out with this
 * release and the next ones until they change.
 */
export default function ReleaseNotesEditor({ preflight, onSaved }: Readonly<Props>) {
  const { t } = useTranslation();
  const [editing, setEditing] = useState(false);
  const [save, { loading }] = useMutation(UPDATE_STORE_LISTING);
  const platform = preflight.store === 'APP_STORE' ? 'IOS' : 'ANDROID';
  const empty = !preflight.release_notes.trim();

  const submit = async (values: ReleaseNotesValues) => {
    try {
      await save({ variables: { input: { whats_new: values.whats_new }, app: preflight.app, platform } });
      notifySuccess(t('techMobile.notesSaved'));
      setEditing(false);
      onSaved();
    } catch (error) {
      notifyError(parseApiError(error));
    }
  };

  if (editing) {
    return <ReleaseNotesForm initial={preflight.release_notes} busy={loading} onCancel={() => setEditing(false)} onSubmit={submit} />;
  }
  return (
    <Stack direction="row" spacing={1} sx={{ alignItems: 'center', justifyContent: 'space-between' }}>
      <Typography variant="caption" sx={{ color: 'text.secondary' }}>
        {t('techMobile.notesWhere')}
      </Typography>
      <DuncitButton size="small" variant="outlined" startIcon={<EditNoteIcon />} onClick={() => setEditing(true)} data-testid="release-notes-edit">
        {t(empty ? 'techMobile.notesAdd' : 'techMobile.notesEdit')}
      </DuncitButton>
    </Stack>
  );
}
