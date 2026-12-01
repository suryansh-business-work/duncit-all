import { useQuery } from '@apollo/client/react';
import { Alert } from '@mui/material';
import { useTranslation } from '@duncit/shell';
import { QueryGuard } from '@duncit/ui';
import { REEL_PROJECT } from '../../reels/queries';
import Studio from '../../reels/studio/Studio';
import type { ReelProject } from '../../reels/types';

/** Reel Studio itself, on this video's reel: the player, the timeline, the settings and the export. */
export default function EmbeddedStudio({ reelId }: Readonly<{ reelId: string }>) {
  const { t } = useTranslation();
  const { data, loading, error } = useQuery<{ reelProject: ReelProject | null }>(REEL_PROJECT, { variables: { id: reelId }, fetchPolicy: 'cache-and-network' });
  const project = data?.reelProject ?? null;
  return (
    <QueryGuard loading={loading && !project} error={error}>
      {project ? <Studio project={project} /> : <Alert severity="warning">{t('ai.reels.studio.notFound')}</Alert>}
    </QueryGuard>
  );
}
