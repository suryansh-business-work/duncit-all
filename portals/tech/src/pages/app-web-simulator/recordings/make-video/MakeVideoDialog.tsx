import { useNavigate } from 'react-router';
import { useMutation } from '@apollo/client/react';
import { useTranslation } from '@duncit/app-settings';
import { videoPath } from '../../shared/paths';
import { useSimulatorAction } from '../../shared/useSimulatorAction';
import FormDialog from '../../studio/FormDialog';
import { MAKE_VIDEO, type RecordingDetail } from '../queries';
import MakeVideoFormBody from './makeVideo.form';
import type { MakeVideoForm } from './makeVideo.types';

interface Props {
  recording: RecordingDetail;
  onClose: () => void;
}

/** Starts a video from one recording and opens it in the editor. The recording itself is never changed. */
export default function MakeVideoDialog({ recording, onClose }: Readonly<Props>) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { busy, run } = useSimulatorAction('SimulatorMakeVideo');
  const [create] = useMutation(MAKE_VIDEO);
  const submit = async (form: MakeVideoForm) => {
    const result = await run('create', () => create({ variables: { input: { ...form, recording_ids: [recording.id] } } }));
    const project = result?.data?.createSimulatorVideoProject;
    if (project) navigate(videoPath(project.id));
  };
  return (
    <FormDialog title={t('simulatorStudio.recordings.makeVideo')} busy={busy} onClose={onClose}>
      <MakeVideoFormBody title={recording.title} busy={busy} onSubmit={submit} onCancel={onClose} />
    </FormDialog>
  );
}
