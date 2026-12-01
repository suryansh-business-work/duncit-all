import { useNavigate } from 'react-router';
import { useMutation } from '@apollo/client/react';
import MovieCreationOutlinedIcon from '@mui/icons-material/MovieCreationOutlined';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/app-settings';
import { videoPath } from '../../../shared/paths';
import { useSimulatorAction } from '../../../shared/useSimulatorAction';
import { CREATE_VIDEO_FROM_RECORDING, type RecordingState } from './queries';

/** Starts a video from this recording, and opens its editor. */
export default function EditVideoButton({ recording }: Readonly<{ recording: Pick<RecordingState, 'id' | 'title'> }>) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [create] = useMutation(CREATE_VIDEO_FROM_RECORDING);
  const { busy, run } = useSimulatorAction('SimulatorVideo');
  const open = async () => {
    const result = await run('create', () => create({ variables: { input: { name: recording.title, recording_ids: [recording.id] } } }));
    const id = result?.data?.createSimulatorVideoProject.id;
    if (id) navigate(videoPath(id));
  };
  return (
    <DuncitButton variant="contained" startIcon={<MovieCreationOutlinedIcon />} loading={busy} onClick={open}>
      {t('simulator.recording.edit')}
    </DuncitButton>
  );
}
