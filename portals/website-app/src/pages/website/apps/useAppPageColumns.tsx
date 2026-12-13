import { useMemo } from 'react';
import { Box, Typography } from '@mui/material';
import { useTranslation } from '@duncit/shell';
import { actionsColumn, dateColumn, type DuncitColumn } from '@duncit/table';
import { StatusChip } from '@duncit/ui';
import type { AppPageRow } from './queries';

const PUBLISHED_COLOR = { true: 'success', false: 'default' } as const;

/** The Apps list: the app by name with its tagline, whether its page is out, when it was last saved. */
export function useAppPageColumns(labelOf: (id: string) => string, onOpen: (row: AppPageRow) => void) {
  const { t } = useTranslation();
  return useMemo<DuncitColumn<AppPageRow>[]>(() => {
    const publishedLabel = (row: AppPageRow) => (row.is_published ? t('websiteApp.apps.published') : t('websiteApp.apps.notPublished'));
    return [
      {
        field: 'app_id',
        headerName: t('websiteApp.apps.colApp'),
        type: 'text',
        flex: 1,
        minWidth: 240,
        valueGetter: (row) => labelOf(row.app_id),
        cellRenderer: (row) => (
          <Box sx={{ minWidth: 0, lineHeight: 1.2 }}>
            <Typography variant="body2" noWrap component="div" sx={{ fontWeight: 600 }}>
              {labelOf(row.app_id)}
            </Typography>
            <Typography variant="caption" noWrap component="div" sx={{ color: 'text.secondary' }}>
              {row.tagline}
            </Typography>
          </Box>
        ),
      },
      {
        field: 'is_published',
        headerName: t('websiteApp.apps.colPage'),
        type: 'boolean',
        width: 160,
        valueGetter: publishedLabel,
        cellRenderer: (row) => <StatusChip status={String(row.is_published)} colorMap={PUBLISHED_COLOR} label={publishedLabel(row)} />,
      },
      dateColumn<AppPageRow>({ field: 'updated_at', headerName: t('websiteApp.apps.colUpdated'), hide: false, width: 160 }),
      actionsColumn<AppPageRow>({
        headerName: t('shell.common.actions'),
        width: 100,
        onEdit: onOpen,
        edit: { ariaLabel: (row) => t('websiteApp.apps.editApp', { vars: { app: labelOf(row.app_id) } }) },
      }),
    ];
  }, [t, labelOf, onOpen]);
}
