import { useQuery } from '@apollo/client/react';
import { List, ListItem, Stack, Typography } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { formatBytes } from '@duncit/media-picker';
import { useTranslation } from '@duncit/shell';
import { QueryGuard, SectionCard } from '@duncit/ui';
import { REEL_EXPORTS, type ReelExportRecord } from '../../reels/export.queries';
import { useClips } from '../clips/useClips';
import { clock } from '../copy';
import { CREATE_VIDEO_SHARE, VIDEO_SHARES, type VideoProject, type VideoShare } from '../queries';
import { useVideoAction } from '../useVideoAction';
import { GenerationStats } from './InsightsPanel';
import ShareCard from './ShareCard';

/** How often the figures are read again while this page is open. */
export const INSIGHTS_POLL_MS = 15_000;

const NO_EXPORTS: ReelExportRecord[] = [];
const NO_SHARES: VideoShare[] = [];

/** An export with its file kept: only these can be downloaded or shared. */
type FinishedExport = ReelExportRecord & { download_url: string };
const isFinished = (row: ReelExportRecord): row is FinishedExport => row.status === 'READY' && Boolean(row.download_url);

interface RowProps {
  row: FinishedExport;
  shared: boolean;
  busy: boolean;
  onShare: () => void;
}

function ExportLine({ row, shared, busy, onShare }: Readonly<RowProps>) {
  const { t } = useTranslation();
  return (
    <ListItem divider sx={{ px: 0, gap: 1, flexWrap: 'wrap' }} data-testid={`video-export-${row.id}`}>
      <Stack sx={{ flex: 1, minWidth: 200 }}>
        <Typography variant="subtitle2" component="h3">
          {row.file_name}
        </Typography>
        <Typography variant="caption" sx={{ color: 'text.secondary' }}>
          {t('marketing.videoGen.final.exportName', { vars: { width: row.width, height: row.height, time: clock(row.duration_ms), size: formatBytes(row.size_bytes) } })}
        </Typography>
      </Stack>
      <DuncitButton component="a" href={row.download_url} download>
        {t('marketing.videoGen.final.download')}
      </DuncitButton>
      {!shared && (
        <DuncitButton variant="contained" loading={busy} onClick={onShare} data-testid={`video-share-new-${row.id}`}>
          {t('marketing.videoGen.final.share')}
        </DuncitButton>
      )}
    </ListItem>
  );
}

/** The finished video: every export, the versions shared, and how they are doing. */
export default function FinalTab({ project }: Readonly<{ project: VideoProject }>) {
  const { t } = useTranslation();
  const reelId = project.reel_project_id ?? '';
  const exportsQuery = useQuery<{ reelExports: ReelExportRecord[] }>(REEL_EXPORTS, { variables: { project_id: reelId }, skip: !reelId, fetchPolicy: 'cache-and-network' });
  const sharesQuery = useQuery<{ videoGenShares: VideoShare[] }>(VIDEO_SHARES, { variables: { project_id: project.id }, fetchPolicy: 'cache-and-network', pollInterval: INSIGHTS_POLL_MS });
  const { jobs } = useClips(project.id);
  const share = useVideoAction(CREATE_VIDEO_SHARE, { done: t('marketing.videoGen.final.shared'), refetch: ['MarketingVideoShares'] });
  const ready = (exportsQuery.data?.reelExports ?? NO_EXPORTS).filter(isFinished);
  const shares = sharesQuery.data?.videoGenShares ?? NO_SHARES;

  return (
    <Stack spacing={2} data-testid="video-final">
      <SectionCard title={t('marketing.videoGen.final.title')} subtitle={t('marketing.videoGen.final.subtitle')}>
        <QueryGuard loading={exportsQuery.loading && !exportsQuery.data} error={exportsQuery.error}>
          {ready.length === 0 ? (
            <Typography variant="body2">{t('marketing.videoGen.final.none')}</Typography>
          ) : (
            <List disablePadding>
              {ready.map((row) => (
                <ExportLine
                  key={row.id}
                  row={row}
                  shared={shares.some((item) => item.export_id === row.id)}
                  busy={share.busy}
                  onShare={() => share.run({ project_id: project.id, export_id: row.id, input: {} })}
                />
              ))}
            </List>
          )}
        </QueryGuard>
      </SectionCard>
      <QueryGuard loading={sharesQuery.loading && !sharesQuery.data} error={sharesQuery.error}>
        {shares.map((item) => (
          <ShareCard key={item.id} share={item} />
        ))}
      </QueryGuard>
      <SectionCard title={t('marketing.videoGen.insights.generation')}>
        <GenerationStats project={project} jobs={jobs} />
      </SectionCard>
    </Stack>
  );
}
