import { useCallback, useMemo, useState } from 'react';
import { useParams } from 'react-router';
import { useQuery } from '@apollo/client/react';
import BrokenImageIcon from '@mui/icons-material/BrokenImage';
import { useSetBreadcrumbs } from '@duncit/shell';
import { EmptyState, QueryGuard } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import { SIMULATOR_PATHS } from '../../shared/paths';
import { useSimulatorAction } from '../../shared/useSimulatorAction';
import { VIDEO, type VideoProject } from '../queries';
import { readTimeline } from './draft/project';
import Studio from './Studio';

function OpenVideo({ project, onReload }: Readonly<{ project: VideoProject; onReload: () => void }>) {
  const { t } = useTranslation();
  useSetBreadcrumbs([{ label: t('simulator.nav.editor'), to: SIMULATOR_PATHS.editor }, { label: project.name }]);
  const timeline = useMemo(() => readTimeline(project.timeline_json), [project.timeline_json]);
  if (!timeline) return <EmptyState icon={<BrokenImageIcon />} title={t('simulatorEditor.studio.brokenTitle')} body={t('simulatorEditor.studio.brokenBody')} />;
  return <Studio project={project} timeline={timeline} onReload={onReload} />;
}

/** One video, opened to be edited. Reloading starts over from what the server has. */
export default function StudioPage() {
  const { id = '' } = useParams();
  const [opened, setOpened] = useState(0);
  // Not from the cache: the revision must be the one the server has now, and the links to the recordings expire.
  const { data, loading, error, refetch } = useQuery(VIDEO, { variables: { id }, fetchPolicy: 'no-cache' });
  const project = data?.simulatorVideoProject;
  const { run } = useSimulatorAction('SimulatorEditor');
  const reload = useCallback(async () => {
    if (await run('reload', () => refetch())) setOpened((count) => count + 1);
  }, [refetch, run]);
  return (
    <QueryGuard loading={loading && !project} error={error} notFound={!project}>
      {project && <OpenVideo key={`${id}:${opened}`} project={project} onReload={reload} />}
    </QueryGuard>
  );
}
