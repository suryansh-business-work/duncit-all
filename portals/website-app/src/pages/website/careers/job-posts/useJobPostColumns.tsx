import { useMemo } from 'react';
import { Box, Chip, Stack, Typography } from '@mui/material';
import DeleteIcon from '@mui/icons-material/Delete';
import EditIcon from '@mui/icons-material/Edit';
import OpenInNewIcon from '@mui/icons-material/OpenInNew';
import PeopleIcon from '@mui/icons-material/People';
import { useDateFormat } from '@duncit/app-settings';
import { DuncitIconButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/shell';
import type { DuncitColumn } from '@duncit/table';
import { StatusChip } from '@duncit/ui';
import { urlConfigs } from '../../../../config/url-configs';
import { EMPLOYMENT_TYPE_KEYS, JOB_STATUS_COLOR, JOB_STATUS_KEYS, WORK_MODE_KEYS, optionsOf } from '../labels';
import type { JobPostRow } from '../queries';

export interface JobPostActions {
  onEdit: (row: JobPostRow) => void;
  onApplications: (row: JobPostRow) => void;
  onDelete: (row: JobPostRow) => void;
}

/** Counts live in other collections, so the server can neither order nor filter on them. */
const COUNT_COLUMN = { type: 'number', sortable: false, filterable: false, width: 130 } as const;

const renderJob = ({ post }: JobPostRow) => (
  <Box sx={{ minWidth: 0, lineHeight: 1.2 }}>
    <Typography variant="body2" noWrap component="div" sx={{ fontWeight: 600 }}>
      {post.title}
    </Typography>
    <Typography variant="caption" noWrap component="div" sx={{ color: 'text.secondary' }}>
      {[post.department, post.location].filter(Boolean).join(' · ')}
    </Typography>
  </Box>
);

export function useJobPostColumns({ onEdit, onApplications, onDelete }: JobPostActions) {
  const { t } = useTranslation();
  const { formatDate } = useDateFormat();

  return useMemo<DuncitColumn<JobPostRow>[]>(() => {
    const employmentTypes = optionsOf(EMPLOYMENT_TYPE_KEYS, t);
    const workModes = optionsOf(WORK_MODE_KEYS, t);
    const labelIn = (options: { value: string; label: string }[], value: string | null | undefined) =>
      options.find((option) => option.value === value)?.label ?? '—';

    const renderStatus = ({ post }: JobPostRow) => (
      <StatusChip status={post.status} colorMap={JOB_STATUS_COLOR} label={t(JOB_STATUS_KEYS[post.status])} />
    );
    const renderPublished = (row: JobPostRow) => (
      <Chip size="small" label={row.is_published ? t('websiteApp.careers.yes') : t('websiteApp.careers.no')} />
    );
    const renderActions = (row: JobPostRow) => (
      <Stack direction="row" component="span" sx={{ justifyContent: 'flex-end' }}>
        {row.is_published && (
          <DuncitIconButton
            size="small"
            href={`${urlConfigs.mainSiteUrl}/careers/${row.post.slug}`}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={t('websiteApp.careers.viewLive', { vars: { title: row.post.title } })}
          >
            <OpenInNewIcon fontSize="small" />
          </DuncitIconButton>
        )}
        <DuncitIconButton size="small" onClick={() => onApplications(row)} aria-label={t('websiteApp.careers.viewApplications', { vars: { title: row.post.title } })}>
          <PeopleIcon fontSize="small" />
        </DuncitIconButton>
        <DuncitIconButton size="small" onClick={() => onEdit(row)} aria-label={t('websiteApp.careers.editJob', { vars: { title: row.post.title } })}>
          <EditIcon fontSize="small" />
        </DuncitIconButton>
        <DuncitIconButton size="small" color="error" onClick={() => onDelete(row)} aria-label={t('websiteApp.careers.deleteJob', { vars: { title: row.post.title } })}>
          <DeleteIcon fontSize="small" />
        </DuncitIconButton>
      </Stack>
    );

    return [
      { field: 'title', headerName: t('websiteApp.careers.colJob'), type: 'text', flex: 1, minWidth: 220, cellRenderer: renderJob, valueGetter: (row) => row.post.title },
      // The job cell already prints these two; the columns are for sorting and filtering.
      { field: 'department', headerName: t('websiteApp.careers.colDepartment'), type: 'text', hide: true, minWidth: 140, valueGetter: (row) => row.post.department },
      { field: 'location', headerName: t('websiteApp.careers.colLocation'), type: 'text', hide: true, minWidth: 140, valueGetter: (row) => row.post.location },
      { field: 'status', headerName: t('shell.common.status'), type: 'text', sortable: false, filterable: false, width: 120, cellRenderer: renderStatus, valueGetter: (row) => row.post.status },
      {
        field: 'apply_by',
        headerName: t('websiteApp.careers.colApplyBy'),
        type: 'date',
        width: 140,
        valueGetter: (row) => (row.post.apply_by ? formatDate(row.post.apply_by) : t('websiteApp.careers.noEndDate')),
      },
      { field: 'view_count', headerName: t('websiteApp.careers.colViews'), type: 'number', filterable: false, width: 110, valueGetter: (row) => row.view_count },
      { ...COUNT_COLUMN, field: 'unique_view_count', headerName: t('websiteApp.careers.colUniqueViews'), hide: true, valueGetter: (row) => row.unique_view_count },
      { ...COUNT_COLUMN, field: 'applications', headerName: t('websiteApp.careers.colApplications'), valueGetter: (row) => row.applications },
      { ...COUNT_COLUMN, field: 'applicants', headerName: t('websiteApp.careers.colApplicants'), hide: true, valueGetter: (row) => row.applicants },
      { ...COUNT_COLUMN, width: 170, field: 'new_applications', headerName: t('websiteApp.careers.colNew'), valueGetter: (row) => row.new_applications },
      { field: 'employment_type', headerName: t('websiteApp.careers.colType'), type: 'enum', options: employmentTypes, hide: true, minWidth: 140, valueGetter: (row) => labelIn(employmentTypes, row.post.employment_type) },
      { field: 'work_mode', headerName: t('websiteApp.careers.colWorkMode'), type: 'enum', options: workModes, hide: true, minWidth: 130, valueGetter: (row) => labelIn(workModes, row.post.work_mode) },
      { field: 'is_published', headerName: t('websiteApp.careers.colOnWebsite'), type: 'boolean', hide: true, width: 130, cellRenderer: renderPublished, valueGetter: (row) => row.is_published },
      {
        field: 'published_at',
        headerName: t('websiteApp.careers.colPosted'),
        type: 'date',
        filterable: false,
        hide: true,
        width: 140,
        valueGetter: (row) => (row.published_at ? formatDate(row.published_at) : '—'),
      },
      { field: 'actions', headerName: t('shell.common.actions'), type: 'actions', width: 170, cellRenderer: renderActions },
    ];
  }, [t, formatDate, onEdit, onApplications, onDelete]);
}
