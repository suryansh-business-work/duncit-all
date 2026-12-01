import { Suspense, lazy } from 'react';
import { Link as RouterLink } from 'react-router';
import { Stack } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { useConfirm } from '@duncit/dialogs';
import { useTranslation } from '@duncit/shell';
import { Loader, SectionCard } from '@duncit/ui';
import { BUILD_VIDEO_REEL, type VideoProject } from '../queries';
import { useVideoAction } from '../useVideoAction';

/** Remotion and its decoder are over a megabyte, fetched only when a video is edited. */
const EmbeddedStudio = lazy(() => import('./EmbeddedStudio'));

/** The edit: the clips laid on a Reel Studio timeline, and the studio to change it in. */
export default function EditTab({ project }: Readonly<{ project: VideoProject }>) {
  const { t } = useTranslation();
  const confirm = useConfirm();
  const { run, busy } = useVideoAction(BUILD_VIDEO_REEL, { done: t('marketing.videoGen.edit.built'), refetch: ['ReelProject'] });
  const reelId = project.reel_project_id;

  const build = async () => {
    const ok =
      !reelId ||
      (await confirm({
        title: t('marketing.videoGen.edit.rebuildTitle'),
        message: t('marketing.videoGen.edit.rebuildMessage'),
        confirmLabel: t('marketing.videoGen.edit.rebuild'),
      }));
    if (ok) await run({ id: project.id });
  };

  return (
    <Stack spacing={2} data-testid="video-edit">
      <SectionCard title={t('marketing.videoGen.edit.title')} subtitle={t('marketing.videoGen.edit.intro')}>
        <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap' }}>
          <DuncitButton variant={reelId ? 'outlined' : 'contained'} loading={busy} onClick={build} data-testid="video-build">
            {reelId ? t('marketing.videoGen.edit.rebuild') : t('marketing.videoGen.edit.build')}
          </DuncitButton>
          {reelId && (
            <DuncitButton component={RouterLink} to={`/studio/reels/${reelId}`}>
              {t('marketing.videoGen.edit.openStudio')}
            </DuncitButton>
          )}
        </Stack>
      </SectionCard>
      {reelId && (
        <Suspense fallback={<Loader variant="page" />}>
          <EmbeddedStudio reelId={reelId} />
        </Suspense>
      )}
    </Stack>
  );
}
