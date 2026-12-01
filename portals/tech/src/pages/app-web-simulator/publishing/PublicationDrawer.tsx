import { useCallback } from 'react';
import { Link as RouterLink } from 'react-router';
import { useQuery } from '@apollo/client/react';
import { Alert, Stack, Typography } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { DetailsDrawer, QueryGuard, StatusChip } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import { parseApiError } from '@duncit/utils';
import { labelOf } from '../shared/labels';
import { SIMULATOR_PATHS, videoPath } from '../shared/paths';
import { PUBLICATION_MEANING_KEY, PUBLICATION_STATUS_COLOR, PUBLICATION_STATUS_KEY } from './labels';
import PublicationActions from './PublicationActions';
import PublicationFacts from './PublicationFacts';
import { PUBLICATION, READINESS, type PublicationDetail } from './queries';
import ReadinessList from './ReadinessList';

const OUTSIDE = { target: '_blank', rel: 'noopener noreferrer' } as const;

function Links({ publication }: Readonly<{ publication: PublicationDetail }>) {
  const { t } = useTranslation();
  return (
    <Stack direction="row" useFlexGap sx={{ gap: 1, flexWrap: 'wrap' }}>
      <DuncitButton size="small" component={RouterLink} to={`${SIMULATOR_PATHS.renders}?render=${publication.render_id}`}>
        {t('simulatorStudio.publish.openRender')}
      </DuncitButton>
      <DuncitButton size="small" component={RouterLink} to={videoPath(publication.project_id)}>
        {t('simulatorStudio.generation.openEditor')}
      </DuncitButton>
      {publication.replaces_id && (
        <DuncitButton size="small" component={RouterLink} to={`${SIMULATOR_PATHS.publishing}?publication=${publication.replaces_id}`}>
          {t('simulatorStudio.publish.openReplaced')}
        </DuncitButton>
      )}
      {publication.video_url && (
        <DuncitButton size="small" href={publication.video_url} {...OUTSIDE}>
          {t('simulatorStudio.publish.openVideo')}
        </DuncitButton>
      )}
      {publication.thumbnail_url && (
        <DuncitButton size="small" href={publication.thumbnail_url} {...OUTSIDE}>
          {t('simulatorStudio.publish.openThumbnail')}
        </DuncitButton>
      )}
    </Stack>
  );
}

function PublicationBody({ id, onChanged }: Readonly<{ id: string; onChanged: () => void }>) {
  const { t } = useTranslation();
  const query = useQuery(PUBLICATION, { variables: { id }, fetchPolicy: 'cache-and-network' });
  const check = useQuery(READINESS, { variables: { id }, fetchPolicy: 'network-only' });
  const publication = query.data?.simulatorPublication;
  const readiness = check.data?.simulatorPublishReadiness;
  const { refetch } = query;
  const { refetch: recheck } = check;
  const reload = useCallback(async () => {
    onChanged();
    await Promise.all([refetch(), recheck()]);
  }, [onChanged, refetch, recheck]);

  return (
    <QueryGuard loading={query.loading && !publication} error={query.error} notFound={!publication}>
      {publication && (
        <Stack spacing={2}>
          <Stack direction="row" spacing={1} role="status" sx={{ alignItems: 'center' }}>
            <StatusChip
              status={publication.status}
              colorMap={PUBLICATION_STATUS_COLOR}
              label={labelOf(PUBLICATION_STATUS_KEY, publication.status, t)}
            />
            <Typography variant="body2">{labelOf(PUBLICATION_MEANING_KEY, publication.status, t)}</Typography>
          </Stack>
          {publication.error_code && (
            <Alert severity="error">
              {publication.error_code}: {publication.error_message}
            </Alert>
          )}
          <Links publication={publication} />
          {check.error && <Alert severity="error">{parseApiError(check.error)}</Alert>}
          {readiness && <ReadinessList readiness={readiness} />}
          <PublicationActions publication={publication} ready={readiness?.ready ?? false} reload={reload} />
          <PublicationFacts publication={publication} />
        </Stack>
      )}
    </QueryGuard>
  );
}

interface Props {
  id: string | null;
  onClose: () => void;
  /** Something the list shows was changed. */
  onChanged: () => void;
}

/** One publication: where it stands, what is missing, and the next thing that can happen to it. */
export default function PublicationDrawer({ id, onClose, onChanged }: Readonly<Props>) {
  const { t } = useTranslation();
  if (!id) return null;
  return (
    <DetailsDrawer open title={t('simulatorStudio.publish.drawerTitle')} closeLabel={t('shell.common.close')} onClose={onClose}>
      <PublicationBody key={id} id={id} onChanged={onChanged} />
    </DetailsDrawer>
  );
}
