import { useMemo } from 'react';
import { useDateFormat } from '@duncit/app-settings';
import { useTranslation } from '@duncit/shell';
import { clientTableFetch, DuncitTable } from '@duncit/table';
import type { LearningVideoReport } from '../../lib/types';
import { videoColumns } from './videoColumns';

/** Every video the person opened in the range, with how they watched it; the rows are already here, so search and sort run in the page. */
export default function UserVideosTable({ videos }: Readonly<{ videos: readonly LearningVideoReport[] }>) {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat({ timeZoneAware: true });
  const columns = useMemo(() => videoColumns(t, formatDateTime), [t, formatDateTime]);
  const fetchRows = useMemo(() => clientTableFetch(videos, (row) => `${row.title} ${row.playlist ?? ''} ${row.portal}`, columns), [videos, columns]);
  return (
    <DuncitTable
      tableId="learning-user-videos"
      columns={columns}
      fetchRows={fetchRows}
      getRowId={(row) => row.tutorial_id}
      searchPlaceholder={t('learning.report.search')}
      emptyText={t('learning.report.noVideos')}
      ariaLabel={t('learning.report.videosTitle')}
    />
  );
}
