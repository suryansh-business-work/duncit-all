import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { useQuery } from '@apollo/client/react';
import { useNavigate, useParams } from 'react-router';
import { Alert, Box, Stack } from '@mui/material';
import EditIcon from '@mui/icons-material/Edit';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/shell';
import { DuncitTabs, tabPanelProps, useTabParam } from '@duncit/tabs';
import { BackHeader, QueryGuard } from '@duncit/ui';
import { VideoBriefForm, briefOf, type VideoBriefFormValues } from '../../../forms/video-brief';
import { VIDEO_GENERATION_PATH } from '../../../lib/routes';
import ClipsTab from '../clips/ClipsTab';
import EditTab from '../edit/EditTab';
import FinalTab from '../final/FinalTab';
import { UPDATE_VIDEO_PROJECT, VIDEO_PROJECT, type VideoProject, type VideoSetup } from '../queries';
import SetupGuide from '../setup/SetupGuide';
import StatusCard from '../status/StatusCard';
import ThinkTab from '../think/ThinkTab';
import { useVideoAction } from '../useVideoAction';
import { useVideoSetup } from '../useVideoSetup';

/** How often a video is read while Deep Think works on it. */
export const PLAN_POLL_MS = 2500;
/** Reel Studio's own strip, inside the Edit tab, has the default key. */
const TAB_KEY = 'selectedtab_video';
const STRIP = 'video';

type Tab = 'think' | 'clips' | 'edit' | 'final';

/** One video, read again while it is being planned. */
function useVideo(id: string | undefined) {
  const [planning, setPlanning] = useState(false);
  const { data, loading, error } = useQuery<{ videoGenProject: VideoProject }>(VIDEO_PROJECT, {
    variables: { id },
    skip: !id,
    fetchPolicy: 'cache-and-network',
    pollInterval: planning ? PLAN_POLL_MS : 0,
  });
  const project = data?.videoGenProject ?? null;
  const status = project?.plan_status;
  useEffect(() => setPlanning(status === 'PLANNING'), [status]);
  return { project, loading: loading && !project, error: project ? undefined : error };
}

function Workspace({ project, setup }: Readonly<{ project: VideoProject; setup: VideoSetup }>) {
  const { t } = useTranslation();
  const items = useMemo(
    () => [
      { value: 'think' as const, label: t('marketing.videoGen.tabs.think') },
      { value: 'clips' as const, label: t('marketing.videoGen.tabs.clips') },
      { value: 'edit' as const, label: t('marketing.videoGen.tabs.edit') },
      { value: 'final' as const, label: t('marketing.videoGen.tabs.final') },
    ],
    [t]
  );
  const tabs = useTabParam<Tab>({ items, fallback: 'think', param: TAB_KEY });
  const panels: Record<Tab, ReactNode> = {
    think: <ThinkTab project={project} />,
    clips: <ClipsTab project={project} setup={setup} />,
    edit: <EditTab project={project} />,
    final: <FinalTab project={project} />,
  };
  return (
    <>
      <DuncitTabs {...tabs} idPrefix={STRIP} aria-label={t('marketing.videoGen.title')} />
      <Box {...tabPanelProps(STRIP, tabs.value)}>{panels[tabs.value]}</Box>
    </>
  );
}

/** One video: its computer, its plan, its clips, its edit and its finished versions. */
export default function VideoProjectPage() {
  const { projectId } = useParams<{ projectId: string }>();
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { project, loading, error } = useVideo(projectId);
  const gate = useVideoSetup();
  const [editing, setEditing] = useState(false);
  const update = useVideoAction(UPDATE_VIDEO_PROJECT, { done: t('marketing.videoGen.brief.saved') });

  const save = async (input: VideoBriefFormValues) => {
    if (await update.run({ id: projectId, input })) setEditing(false);
  };

  return (
    <Stack spacing={2} data-testid="video-project-page">
      <BackHeader
        title={project?.name ?? t('marketing.videoGen.title')}
        backAriaLabel={t('marketing.videoGen.back')}
        onBack={() => navigate(VIDEO_GENERATION_PATH)}
        actions={
          project && (
            <DuncitButton startIcon={<EditIcon />} onClick={() => setEditing(true)} data-testid="video-brief-edit">
              {t('marketing.videoGen.brief.edit')}
            </DuncitButton>
          )
        }
      />
      <QueryGuard loading={loading || gate.loading} error={error ?? gate.error}>
        {project && gate.setup ? (
          <>
            <StatusCard setup={gate.setup} />
            {!gate.setup.ready && <SetupGuide reasons={gate.setup.reasons} />}
            <Workspace project={project} setup={gate.setup} />
          </>
        ) : (
          <Alert severity="warning">{t('marketing.videoGen.notFound')}</Alert>
        )}
      </QueryGuard>
      {project && <VideoBriefForm open={editing} initialValues={briefOf(project)} submitting={update.busy} onClose={() => setEditing(false)} onSubmit={save} />}
    </Stack>
  );
}
