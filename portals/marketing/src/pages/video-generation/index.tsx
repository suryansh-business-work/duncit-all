import { useCallback, useState } from 'react';
import { useQuery } from '@apollo/client/react';
import { useNavigate } from 'react-router';
import { Box, Stack } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import { DuncitButton } from '@duncit/buttons';
import { useConfirm } from '@duncit/dialogs';
import { useTranslation, type Translate } from '@duncit/shell';
import { PageHeader, QueryGuard, type PortalTourStep } from '@duncit/ui';
import { VideoBriefForm, type VideoBriefFormValues } from '../../forms/video-brief';
import { VIDEO_GENERATION_PATH } from '../../lib/routes';
import RunsGuide from '../activity-page/RunsGuide';
import { CREATE_VIDEO_PROJECT, DELETE_VIDEO_PROJECT, VIDEO_PROJECTS, type VideoProject } from './queries';
import ModelList from './setup/ModelList';
import SetupGuide from './setup/SetupGuide';
import StatusCard from './status/StatusCard';
import { useVideoAction } from './useVideoAction';
import { useVideoSetup } from './useVideoSetup';
import VideosTable from './VideosTable';

const EMPTY: VideoProject[] = [];
const REFRESH = ['MarketingVideoProjects'];

const tourSteps = (t: Translate): PortalTourStep[] => [
  { anchor: 'video-status', title: t('marketing.videoGen.tourStatusTitle'), body: t('marketing.videoGen.tourStatusBody') },
  { anchor: 'video-new', title: t('marketing.videoGen.tourNewTitle'), body: t('marketing.videoGen.tourNewBody') },
];

/** Create, delete and open from the list. */
function useVideoList() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const confirm = useConfirm();
  const [creating, setCreating] = useState(false);
  const create = useVideoAction<{ createVideoGenProject: VideoProject }>(CREATE_VIDEO_PROJECT, { done: t('marketing.videoGen.list.created'), refetch: REFRESH });
  const remove = useVideoAction(DELETE_VIDEO_PROJECT, { done: t('marketing.videoGen.list.deleted'), refetch: REFRESH });
  const { run: runRemove } = remove;

  const open = useCallback((row: Pick<VideoProject, 'id'>) => navigate(`${VIDEO_GENERATION_PATH}/${row.id}`), [navigate]);
  const submit = async (input: VideoBriefFormValues) => {
    const result = await create.run({ input });
    if (!result) return;
    setCreating(false);
    open(result.createVideoGenProject);
  };
  const destroy = useCallback(
    async (row: VideoProject) => {
      const ok = await confirm({
        title: t('marketing.videoGen.list.deleteTitle'),
        message: t('marketing.videoGen.list.deleteMessage', { vars: { name: row.name } }),
        confirmLabel: t('shell.common.delete'),
        destructive: true,
      });
      if (ok) await runRemove({ id: row.id });
    },
    [confirm, runRemove, t]
  );
  return { creating, setCreating, saving: create.busy, open, submit, destroy };
}

/** Video Generation: the paired computer, what is missing, and every video. */
export default function VideoGenerationPage() {
  const { t } = useTranslation();
  const { setup, loading, error } = useVideoSetup();
  const projects = useQuery<{ videoGenProjects: VideoProject[] }>(VIDEO_PROJECTS, { fetchPolicy: 'cache-and-network' });
  const list = useVideoList();

  return (
    <Stack spacing={2} data-testid="video-generation-page">
      <PageHeader
        title={t('marketing.videoGen.title')}
        subtitle={t('marketing.videoGen.subtitle')}
        actions={
          <DuncitButton variant="contained" startIcon={<AddIcon />} onClick={() => list.setCreating(true)} data-tour="video-new" data-testid="video-new">
            {t('marketing.videoGen.newVideo')}
          </DuncitButton>
        }
      />
      <RunsGuide
        id="marketing.videoGeneration"
        summary={t('marketing.videoGen.guide')}
        steps={[t('marketing.videoGen.guideStep1'), t('marketing.videoGen.guideStep2'), t('marketing.videoGen.guideStep3'), t('marketing.videoGen.guideStep4')]}
        tour={tourSteps(t)}
      />
      <QueryGuard loading={loading} error={error}>
        {setup && (
          <>
            <Box data-tour="video-status">
              <StatusCard setup={setup} />
            </Box>
            {!setup.ready && <SetupGuide reasons={setup.reasons} />}
            <ModelList models={setup.models} ready={setup.ready} />
          </>
        )}
      </QueryGuard>
      <QueryGuard loading={projects.loading && !projects.data} error={projects.error}>
        <VideosTable rows={projects.data?.videoGenProjects ?? EMPTY} onOpen={list.open} onDelete={list.destroy} />
      </QueryGuard>
      <VideoBriefForm open={list.creating} submitting={list.saving} onClose={() => list.setCreating(false)} onSubmit={list.submit} />
    </Stack>
  );
}
