import { useCallback, useRef } from 'react';
import { useApolloClient, useMutation } from '@apollo/client/react';
import { useNavigate } from 'react-router';
import AddIcon from '@mui/icons-material/Add';
import { DuncitButton } from '@duncit/buttons';
import { notifyError, notifySuccess, useConfirm } from '@duncit/dialogs';
import { useTranslation } from '@duncit/shell';
import { DuncitTable, useApolloTableFetch } from '@duncit/table';
import { parseApiError } from '@duncit/utils';
import { DELETE_CONTENT } from '../../content/queries';
import { JOB_POSTS_TABLE, type JobPostRow } from '../queries';
import { useJobPostColumns } from './useJobPostColumns';

const getJobRowId = (row: JobPostRow) => row.post.id;

/** Every opening, open or not, with how many people saw it and applied. */
export default function JobPostsTab() {
  const { t } = useTranslation();
  const client = useApolloClient();
  const navigate = useNavigate();
  const confirm = useConfirm();
  const refetchRef = useRef<(() => void) | null>(null);
  const [deleteContent] = useMutation(DELETE_CONTENT);
  const fetchRows = useApolloTableFetch<JobPostRow>(client, JOB_POSTS_TABLE, 'jobPostsTable');

  const onEdit = useCallback((row: JobPostRow) => navigate(`/careers/${row.post.id}`), [navigate]);
  const onApplications = useCallback((row: JobPostRow) => navigate(`/job-applications?job=${row.post.id}`), [navigate]);
  const onDelete = useCallback(
    async (row: JobPostRow) => {
      const ok = await confirm({
        title: t('websiteApp.careers.deleteTitle'),
        message: t('websiteApp.careers.deleteMessage', { vars: { title: row.post.title } }),
        destructive: true,
        confirmLabel: t('shell.common.delete'),
      });
      if (!ok) return;
      try {
        await deleteContent({ variables: { id: row.post.id } });
        notifySuccess(t('websiteApp.careers.deleted'));
        refetchRef.current?.();
      } catch (error) {
        notifyError(parseApiError(error));
      }
    },
    [confirm, deleteContent, t],
  );
  const columns = useJobPostColumns({ onEdit, onApplications, onDelete });

  return (
    <DuncitTable<JobPostRow>
      tableId="website-job-posts"
      columns={columns}
      fetchRows={fetchRows}
      getRowId={getJobRowId}
      onRowClick={onEdit}
      toolbarActions={
        <DuncitButton size="small" variant="contained" startIcon={<AddIcon />} onClick={() => navigate('/careers/new')}>
          {t('websiteApp.careers.newJob')}
        </DuncitButton>
      }
      emptyText={t('websiteApp.careers.empty')}
      defaultSort={{ field: 'sort_order', dir: 'asc' }}
      searchPlaceholder={t('websiteApp.careers.search')}
      refetchRef={refetchRef}
    />
  );
}
