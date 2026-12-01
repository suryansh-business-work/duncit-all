import { useMemo } from 'react';
import { DuncitTable, clientTableFetch, type DuncitColumn } from '@duncit/table';
import type { TutorialInsightRow } from '@duncit/gql-types';
import { useTranslation } from '@duncit/shell';

const getRowId = (row: TutorialInsightRow) => row.tutorial_id;

/** The range's figures, one row per learning, most watched first. */
export default function InsightsTable({ rows }: Readonly<{ rows: TutorialInsightRow[] }>) {
  const { t } = useTranslation();
  const columns = useMemo<DuncitColumn<TutorialInsightRow>[]>(
    () => [
      { field: 'title', headerName: t('support.tutorialInsights.colLearning'), type: 'text', flex: 1.6, minWidth: 220 },
      { field: 'plays', headerName: t('support.tutorialInsights.colPlays'), type: 'number', width: 100 },
      { field: 'views', headerName: t('support.tutorials.colViews'), type: 'number', width: 100 },
      { field: 'likes', headerName: t('support.tutorials.colLikes'), type: 'number', width: 100 },
      { field: 'comments', headerName: t('support.tutorials.colComments'), type: 'number', width: 120 },
      { field: 'saves', headerName: t('support.tutorials.colSaves'), type: 'number', width: 100 },
      { field: 'shares', headerName: t('support.tutorials.colShares'), type: 'number', width: 100 },
      { field: 'downloads', headerName: t('support.tutorials.colDownloads'), type: 'number', width: 130 },
      { field: 'helpful', headerName: t('support.tutorials.colHelpful'), type: 'number', width: 110 },
    ],
    [t],
  );
  const fetchRows = useMemo(() => clientTableFetch(rows, (row) => row.title, columns), [rows, columns]);

  return (
    <DuncitTable<TutorialInsightRow>
      tableId="support-tutorial-insights"
      columns={columns}
      fetchRows={fetchRows}
      getRowId={getRowId}
      emptyText={t('support.tutorialInsights.empty')}
      defaultSort={{ field: 'views', dir: 'desc' }}
      searchPlaceholder={t('support.tutorials.searchPlaceholder')}
    />
  );
}
