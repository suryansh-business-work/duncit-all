import { useMemo } from 'react';
import PublishIcon from '@mui/icons-material/PublishOutlined';
import SubtitlesIcon from '@mui/icons-material/SubtitlesOutlined';
import UnpublishedIcon from '@mui/icons-material/UnpublishedOutlined';
import { DuncitIconButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/shell';
import { actionsColumn, type DuncitColumn } from '@duncit/table';
import { TutorialTitleCell, useTutorialTranslation } from '@duncit/tutorial-form';
import { StatusChip } from '@duncit/ui';
import { formatTutorialDuration } from '@duncit/utils';
import type { AppTutorialRow } from '../queries';

export interface AppVideoHandlers {
  onEdit: (row: AppTutorialRow) => void;
  onDelete: (row: AppTutorialRow) => void;
  onToggle: (row: AppTutorialRow) => void;
  onCaptions: (row: AppTutorialRow) => void;
}

const STATUS_COLOR = { PUBLISHED: 'success', DRAFT: 'default' } as const;

const renderTitle = (row: AppTutorialRow) => <TutorialTitleCell row={row} />;

/** One app's Learning videos: what each is, whether it is out, its reach, and what can be done to it. */
export function useAppVideoColumns({ onEdit, onDelete, onToggle, onCaptions }: AppVideoHandlers) {
  const { t } = useTranslation();
  const { t: tt } = useTutorialTranslation();
  return useMemo<DuncitColumn<AppTutorialRow>[]>(() => {
    const statusLabel = (row: AppTutorialRow) => tt(row.status === 'PUBLISHED' ? 'support.tutorials.statusPublished' : 'support.tutorials.statusDraft');
    const languageLabel = (row: AppTutorialRow) => tt(row.language === 'hi' ? 'support.tutorials.languageHindi' : 'support.tutorials.languageEnglish');
    const renderExtra = (row: AppTutorialRow) => {
      const published = row.status === 'PUBLISHED';
      const toggleLabel = tt(published ? 'support.tutorials.actionUnpublish' : 'support.tutorials.actionPublish');
      return (
        <>
          <DuncitIconButton size="small" aria-label={t('websiteApp.apps.videos.captions', { vars: { title: row.title } })} onClick={() => onCaptions(row)}>
            <SubtitlesIcon fontSize="small" />
          </DuncitIconButton>
          <DuncitIconButton size="small" aria-label={`${toggleLabel}: ${row.title}`} onClick={() => onToggle(row)}>
            {published ? <UnpublishedIcon fontSize="small" /> : <PublishIcon fontSize="small" />}
          </DuncitIconButton>
        </>
      );
    };
    return [
      { field: 'title', headerName: tt('support.tutorials.colTitle'), type: 'text', flex: 1.6, minWidth: 260, cellRenderer: renderTitle, valueGetter: (row) => row.title },
      {
        field: 'status',
        headerName: tt('support.tutorials.colStatus'),
        type: 'enum',
        options: [
          { value: 'DRAFT', label: tt('support.tutorials.statusDraft') },
          { value: 'PUBLISHED', label: tt('support.tutorials.statusPublished') },
        ],
        width: 130,
        valueGetter: statusLabel,
        cellRenderer: (row) => <StatusChip status={row.status} colorMap={STATUS_COLOR} label={statusLabel(row)} />,
      },
      {
        field: 'language',
        headerName: tt('support.tutorials.colLanguage'),
        type: 'enum',
        options: [
          { value: 'en', label: tt('support.tutorials.languageEnglish') },
          { value: 'hi', label: tt('support.tutorials.languageHindi') },
        ],
        width: 120,
        valueGetter: languageLabel,
      },
      { field: 'duration_sec', headerName: tt('support.tutorials.colDuration'), type: 'number', width: 100, valueGetter: (row) => formatTutorialDuration(row.duration_sec) },
      { field: 'view_count', headerName: tt('support.tutorials.colViews'), type: 'number', width: 100 },
      { field: 'sort_order', headerName: tt('support.tutorials.colOrder'), type: 'number', width: 90 },
      actionsColumn<AppTutorialRow>({ headerName: t('shell.common.actions'), width: 190, onEdit, onDelete, renderExtra }),
    ];
  }, [t, tt, onEdit, onDelete, onToggle, onCaptions]);
}
