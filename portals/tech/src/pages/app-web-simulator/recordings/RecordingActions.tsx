import { useState } from 'react';
import { useMutation } from '@apollo/client/react';
import { Stack } from '@mui/material';
import DeleteOutlinedIcon from '@mui/icons-material/DeleteOutlined';
import DownloadIcon from '@mui/icons-material/Download';
import EditIcon from '@mui/icons-material/Edit';
import MovieCreationIcon from '@mui/icons-material/MovieCreation';
import { DuncitButton } from '@duncit/buttons';
import { useConfirm } from '@duncit/dialogs';
import { useTranslation } from '@duncit/app-settings';
import { useSimulatorAccess } from '../shared/access';
import { useSimulatorAction } from '../shared/useSimulatorAction';
import { EditRecordingDialog } from './edit';
import { MakeVideoDialog } from './make-video';
import { DELETE_RECORDING, DOWNLOAD_RECORDING, type RecordingDetail } from './queries';

interface Props {
  recording: RecordingDetail;
  canEdit: boolean;
  onClose: () => void;
  onChanged: () => void;
}

type Open = 'edit' | 'video' | null;

/** A link that saves the file: the server answers it as an attachment, so the page stays. */
function saveFrom(url: string, fileName: string): void {
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName;
  anchor.rel = 'noopener';
  anchor.click();
}

/** What may be done with a recording, each only for whoever may do it. */
export default function RecordingActions({ recording, canEdit, onClose, onChanged }: Readonly<Props>) {
  const { t } = useTranslation();
  const confirm = useConfirm();
  const { can, isAdmin, access } = useSimulatorAccess();
  const { run } = useSimulatorAction('SimulatorRecording');
  const [download] = useMutation(DOWNLOAD_RECORDING);
  const [remove] = useMutation(DELETE_RECORDING);
  const [open, setOpen] = useState<Open>(null);
  const ready = recording.status === 'READY';
  const finished = ready || recording.status === 'FAILED';
  const own = isAdmin || recording.owner_id === access?.user_id;
  const closeDialog = () => setOpen(null);

  const save = async () => {
    const result = await run('download', () => download({ variables: { id: recording.id } }));
    const link = result?.data?.downloadSimulatorRecording;
    if (link) saveFrom(link.url, link.file_name);
  };
  const removeIt = async () => {
    const agreed = await confirm({
      title: t('simulatorStudio.recordings.deleteTitle'),
      message: t('simulatorStudio.recordings.deleteMessage', { vars: { title: recording.title } }),
      confirmLabel: t('shell.common.delete'),
      destructive: true,
    });
    if (!agreed) return;
    const result = await run('delete', () => remove({ variables: { id: recording.id } }), t('simulatorStudio.recordings.deleted'));
    if (!result) return;
    onChanged();
    onClose();
  };

  return (
    <Stack direction="row" useFlexGap sx={{ gap: 1, flexWrap: 'wrap' }}>
      {ready && can('simulator.video.edit') && (
        <DuncitButton variant="contained" startIcon={<MovieCreationIcon />} onClick={() => setOpen('video')}>
          {t('simulatorStudio.recordings.makeVideo')}
        </DuncitButton>
      )}
      {ready && can('simulator.recordings.download') && (
        <DuncitButton variant="outlined" startIcon={<DownloadIcon />} onClick={save}>
          {t('simulatorStudio.recordings.download')}
        </DuncitButton>
      )}
      {canEdit && (
        <DuncitButton variant="outlined" startIcon={<EditIcon />} onClick={() => setOpen('edit')}>
          {t('simulatorStudio.recordings.edit')}
        </DuncitButton>
      )}
      {finished && own && can('simulator.recordings.delete') && (
        <DuncitButton variant="outlined" color="error" startIcon={<DeleteOutlinedIcon />} onClick={removeIt}>
          {t('shell.common.delete')}
        </DuncitButton>
      )}
      {open === 'edit' && <EditRecordingDialog recording={recording} onClose={closeDialog} onSaved={onChanged} />}
      {open === 'video' && <MakeVideoDialog recording={recording} onClose={closeDialog} />}
    </Stack>
  );
}
