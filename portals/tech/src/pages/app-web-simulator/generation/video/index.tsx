import { useCallback, useState } from 'react';
import { Link as RouterLink, useParams } from 'react-router';
import { useQuery } from '@apollo/client/react';
import { Stack } from '@mui/material';
import TimelineIcon from '@mui/icons-material/Timeline';
import { DuncitButton } from '@duncit/buttons';
import { useSetBreadcrumbs } from '@duncit/shell';
import { PageHeader, QueryGuard } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import { useSimulatorAccess } from '../../shared/access';
import { SIMULATOR_PATHS, videoPath } from '../../shared/paths';
import { GENERATION_PROJECT, VIDEO_ESTIMATE, type Estimate, type GenerationProject } from '../queries';
import CaptionsSection from './CaptionsSection';
import EstimateSection from './EstimateSection';
import NarrationSection from './NarrationSection';
import { ScriptRequestSection } from './request';
import { ScriptSection } from './script';
import VoicesSection from './VoicesSection';

interface SectionsProps {
  project: GenerationProject;
  estimate: Estimate | undefined;
  /** Reads the video and the estimate again: what one step made, the next one uses. */
  reload: () => Promise<void>;
}

function Sections({ project, estimate, reload }: Readonly<SectionsProps>) {
  const { can } = useSimulatorAccess();
  const canGenerate = can('simulator.video.generate');
  const [unsaved, setUnsaved] = useState(false);
  return (
    <Stack spacing={2}>
      {canGenerate && <ScriptRequestSection project={project} reload={reload} />}
      {/* Keyed by the script itself, so captions made meanwhile do not throw away what is being typed. */}
      <ScriptSection key={JSON.stringify(project.script)} project={project} reload={reload} onUnsaved={setUnsaved} />
      {canGenerate && estimate && <NarrationSection project={project} estimate={estimate} unsaved={unsaved} reload={reload} />}
      <VoicesSection assets={project.assets} />
      <CaptionsSection project={project} canTranslate={canGenerate} reload={reload} />
    </Stack>
  );
}

/** Tech → App Web Simulator → Video Generation → one video: what it would cost first, then the script, the voice and the captions. */
export default function GenerationPage() {
  const { t } = useTranslation();
  const { id = '' } = useParams();
  const video = useQuery(GENERATION_PROJECT, { variables: { id }, fetchPolicy: 'network-only' });
  const estimate = useQuery(VIDEO_ESTIMATE, { variables: { id }, fetchPolicy: 'network-only' });
  const project = video.data?.simulatorVideoProject;
  const title = project?.name ?? t('simulator.nav.generation');
  useSetBreadcrumbs([{ label: t('simulator.nav.generation'), to: SIMULATOR_PATHS.generation }, { label: title }]);
  const { refetch: refetchVideo } = video;
  const { refetch: refetchEstimate } = estimate;
  const reload = useCallback(async () => {
    await Promise.all([refetchVideo(), refetchEstimate()]);
  }, [refetchVideo, refetchEstimate]);

  return (
    <Stack spacing={3}>
      <PageHeader
        title={title}
        subtitle={t('simulatorStudio.generation.videoSubtitle')}
        actions={
          <DuncitButton variant="outlined" startIcon={<TimelineIcon />} component={RouterLink} to={videoPath(id)}>
            {t('simulatorStudio.generation.openEditor')}
          </DuncitButton>
        }
      />
      <EstimateSection estimate={estimate.data?.simulatorVideoEstimate} loading={estimate.loading} error={estimate.error} />
      <QueryGuard loading={video.loading && !project} error={video.error} notFound={!project}>
        {project && <Sections project={project} estimate={estimate.data?.simulatorVideoEstimate} reload={reload} />}
      </QueryGuard>
    </Stack>
  );
}
