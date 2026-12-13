import { useCallback } from 'react';
import { Link as RouterLink } from 'react-router';
import { useApolloClient } from '@apollo/client/react';
import { Alert, Dialog, DialogContent, DialogTitle, Stack } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import InsightsIcon from '@mui/icons-material/Insights';
import SettingsIcon from '@mui/icons-material/SettingsOutlined';
import { DuncitButton } from '@duncit/buttons';
import { useApolloTableFetch } from '@duncit/table';
import { PageHeader } from '@duncit/ui';
import { useTranslation } from '@duncit/shell';
import { TUTORIALS_TABLE, type TutorialRow } from './queries';
import TutorialPreviewDialog from './TutorialPreviewDialog';
import TutorialsTable from './TutorialsTable';
import TutorialStatsCard from './TutorialStatsCard';
import { useTutorialCrud } from './useTutorialCrud';
import { useTutorialRowActions } from './useTutorialRowActions';
import { useTutorialSettings } from './useTutorialSettings';
import { useTutorialTopics } from './useTutorialTopics';
import { useTutorialAppOptions } from '@duncit/tutorial-form';
import { TutorialForm, blankTutorialValues, toTutorialFormValues } from './tutorial-form';

/** Support → Tutorials → Videos: the short how-to videos members watch from the app menu. */
export default function TutorialsPage() {
  const { t } = useTranslation();
  const client = useApolloClient();
  const topics = useTutorialTopics();
  const apps = useTutorialAppOptions();
  const crud = useTutorialCrud();
  const { settings, videoRules } = useTutorialSettings();
  const { refetchRef, remove } = crud;
  const refetchRows = useCallback(() => refetchRef.current?.(), [refetchRef]);
  const row = useTutorialRowActions(refetchRows);
  const { togglePublished, copyLink } = row;
  const onDelete = useCallback(
    (target: TutorialRow) => {
      remove(target).catch(() => undefined);
    },
    [remove],
  );
  const onCopyLink = useCallback(
    (target: TutorialRow) => {
      copyLink(target).catch(() => undefined);
    },
    [copyLink],
  );
  const onTogglePublished = useCallback(
    (target: TutorialRow) => {
      togglePublished(target).catch(() => undefined);
    },
    [togglePublished],
  );
  const fetchRows = useApolloTableFetch<TutorialRow>(client, TUTORIALS_TABLE, 'tutorialsTable');

  const initialValues = crud.editing
    ? toTutorialFormValues(crud.editing)
    : blankTutorialValues(topics.options[0]?.value ?? '');

  return (
    <Stack spacing={2}>
      <PageHeader
        title={t('support.tutorials.title')}
        subtitle={t('support.tutorials.subtitle')}
        actions={
          <Stack direction="row" spacing={1}>
            <DuncitButton component={RouterLink} to="/learnings/insights" variant="outlined" startIcon={<InsightsIcon />} data-testid="tutorial-open-insights">
              {t('support.tutorials.openInsights')}
            </DuncitButton>
            <DuncitButton component={RouterLink} to="/learnings/settings" variant="outlined" startIcon={<SettingsIcon />} data-testid="tutorial-open-settings">
              {t('support.tutorials.openSettings')}
            </DuncitButton>
          </Stack>
        }
      />
      <TutorialStatsCard />
      {topics.error && <Alert severity="error">{t('support.tutorials.topicsLoadFailed')}</Alert>}
      <TutorialsTable
        fetchRows={fetchRows}
        refetchRef={crud.refetchRef}
        topicOptions={topics.options}
        labelOfTopic={topics.labelOf}
        toolbarActions={
          <DuncitButton
            size="small"
            variant="contained"
            startIcon={<AddIcon />}
            onClick={crud.openNew}
            data-testid="tutorial-new"
          >
            {t('support.tutorials.newTutorial')}
          </DuncitButton>
        }
        onEdit={crud.openEdit}
        onDelete={onDelete}
        onPreview={row.setPreview}
        onInsights={row.openInsights}
        onCopyLink={onCopyLink}
        onTogglePublished={onTogglePublished}
      />
      <TutorialPreviewDialog row={row.preview} onClose={() => row.setPreview(null)} />
      <Dialog open={crud.open} onClose={crud.close} fullWidth maxWidth="md">
        <DialogTitle>{crud.editing ? t('support.tutorials.editTitle') : t('support.tutorials.newTitle')}</DialogTitle>
        <DialogContent dividers>
          <TutorialForm
            key={crud.editing?.id ?? 'new'}
            initialValues={initialValues}
            topicOptions={topics.options}
            appOptions={apps.options}
            settings={settings}
            videoRules={videoRules}
            topicsHref="/learnings/topics"
            settingsHref="/learnings/settings"
            submitting={crud.saving}
            errorMessage={crud.error}
            onSubmit={(values) => {
              crud.submit(values).catch(() => undefined);
            }}
            onCancel={crud.close}
          />
        </DialogContent>
      </Dialog>
    </Stack>
  );
}
