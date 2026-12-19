import { useMemo, useState } from 'react';
import { useMutation, useQuery } from '@apollo/client/react';
import { Alert, Dialog, DialogContent, DialogTitle } from '@mui/material';
import { notifySuccess } from '@duncit/dialogs';
import { useTranslation } from '@duncit/shell';
import {
  TutorialForm,
  blankTutorialValues,
  saveErrorMessage,
  toTutorialFormValues,
  toTutorialInput,
  useTutorialAppOptions,
  useTutorialTranslation,
  type TutorialFormOutput,
} from '@duncit/tutorial-form';
import { APP_TUTORIAL_TOPICS, CREATE_APP_TUTORIAL, UPDATE_APP_TUTORIAL, type AppTutorialRow, type AppTutorialTopicsData } from '../queries';

interface Props {
  appId: string;
  /** The video being edited, 'new' for a new one, null when closed. */
  editing: AppTutorialRow | 'new' | null;
  onClose: () => void;
  onSaved: () => void;
}

/**
 * The Learning editor (@duncit/tutorial-form) in a dialog, a new video starting
 * listed under this app. Learnings › Settings stay with Support: the server
 * applies their limits and says why it refuses.
 */
export default function AppVideoDialog({ appId, editing, onClose, onSaved }: Readonly<Props>) {
  const { t } = useTranslation();
  const { t: tt } = useTutorialTranslation();
  const apps = useTutorialAppOptions();
  const topics = useQuery<AppTutorialTopicsData>(APP_TUTORIAL_TOPICS, { skip: editing === null, fetchPolicy: 'cache-and-network' });
  const [create, created] = useMutation(CREATE_APP_TUTORIAL);
  const [update, updated] = useMutation(UPDATE_APP_TUTORIAL);
  const [error, setError] = useState<string | null>(null);
  const row = editing === 'new' ? null : editing;
  const topicOptions = useMemo(() => (topics.data?.tutorialTopics ?? []).map((topic) => ({ value: topic.key, label: topic.label })), [topics.data]);
  const initialValues = row ? toTutorialFormValues(row) : blankTutorialValues(topicOptions[0]?.value, [appId]);
  // Shown once the topics are in (or could not be read), so a new video starts on the first topic.
  const ready = editing !== null && !(topics.loading && !topics.data);
  const close = () => {
    setError(null);
    onClose();
  };

  const submit = async (values: TutorialFormOutput) => {
    setError(null);
    const input = toTutorialInput(values);
    try {
      if (row) await update({ variables: { tutorial_id: row.id, input } });
      else await create({ variables: { input } });
      notifySuccess(tt(row ? 'support.tutorials.updated' : 'support.tutorials.created'));
      close();
      onSaved();
    } catch (error_) {
      setError(saveErrorMessage(error_, tt('support.tutorials.saveFailed')));
    }
  };

  return (
    <Dialog open={editing !== null} onClose={close} fullWidth maxWidth="md">
      <DialogTitle>{tt(row ? 'support.tutorials.editTitle' : 'support.tutorials.newTitle')}</DialogTitle>
      <DialogContent dividers>
        {topics.error && <Alert severity="error">{t('websiteApp.apps.videos.topicsLoadFailed')}</Alert>}
        {ready && (
          <TutorialForm
            key={row?.id ?? 'new'}
            initialValues={initialValues}
            topicOptions={topicOptions}
            appOptions={apps.options}
            settings={null}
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
