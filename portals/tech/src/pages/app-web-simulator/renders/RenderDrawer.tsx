import { useQuery } from '@apollo/client/react';
import { Alert, Box, Stack } from '@mui/material';
import { DetailsDrawer, QueryGuard } from '@duncit/ui';
import { formatDateTime, useTranslation } from '@duncit/app-settings';
import Facts from '../../security/Facts';
import { clock, fileSize, pixels } from '../shared/format';
import { usePolling } from '../studio/usePolling';
import VideoPlayer from '../studio/VideoPlayer';
import { RENDER_PENDING } from './labels';
import { RENDER, type RenderDetail } from './queries';
import RenderActions from './RenderActions';
import RenderProgress from './RenderProgress';

function RenderFacts({ render }: Readonly<{ render: RenderDetail }>) {
  const { t } = useTranslation();
  return (
    <Facts
      items={[
        { label: t('simulatorStudio.renders.video'), value: render.project_name },
        { label: t('simulatorStudio.scenarios.version'), value: render.revision },
        { label: t('simulatorStudio.recordings.size'), value: pixels(render.width, render.height) },
        { label: t('simulatorStudio.options.fps'), value: render.fps },
        { label: t('simulatorStudio.recordings.length'), value: clock(render.duration_ms) },
        { label: t('simulatorStudio.recordings.fileSize'), value: render.size_bytes > 0 && fileSize(render.size_bytes) },
        { label: t('simulatorStudio.recordings.codec'), value: render.codec },
        { label: t('simulatorStudio.renders.attempts'), value: String(render.attempts) },
        { label: t('simulatorStudio.scenarios.owner'), value: render.owner_name },
        { label: t('shell.common.created'), value: formatDateTime(render.created_at) },
        { label: t('simulatorStudio.runs.startedAt'), value: render.started_at && formatDateTime(render.started_at) },
        { label: t('simulatorStudio.runs.finishedAt'), value: render.finished_at && formatDateTime(render.finished_at) },
        { label: t('simulatorStudio.recordings.checksum'), value: render.checksum_sha256, mono: true, wide: true },
      ]}
    />
  );
}

function RenderBody({ id, onChanged }: Readonly<{ id: string; onChanged: () => void }>) {
  const { t } = useTranslation();
  const query = useQuery(RENDER, { variables: { id }, fetchPolicy: 'cache-and-network' });
  const render = query.data?.simulatorRender;
  usePolling(query, render !== undefined && RENDER_PENDING.has(render.status));
  return (
    <QueryGuard loading={query.loading && !render} error={query.error} notFound={!render}>
      {render && (
        <Stack spacing={2}>
          <Box role="status">
            <RenderProgress render={render} />
          </Box>
          {render.error_code && (
            <Alert severity="error">
              {render.error_code}: {render.error_message}
            </Alert>
          )}
          {render.status === 'COMPLETED' && (
            <VideoPlayer src={render.url} poster={render.poster_url} label={t('simulatorStudio.renders.player', { vars: { name: render.project_name } })} />
          )}
          <RenderActions render={render} onChanged={onChanged} refetch={query.refetch} />
          <RenderFacts render={render} />
        </Stack>
      )}
    </QueryGuard>
  );
}

/** One render, followed until it ends. */
export default function RenderDrawer({ id, onClose, onChanged }: Readonly<{ id: string | null; onClose: () => void; onChanged: () => void }>) {
  const { t } = useTranslation();
  if (!id) return null;
  return (
    <DetailsDrawer open title={t('simulatorStudio.renders.drawerTitle')} closeLabel={t('shell.common.close')} onClose={onClose}>
      <RenderBody key={id} id={id} onChanged={onChanged} />
    </DetailsDrawer>
  );
}
