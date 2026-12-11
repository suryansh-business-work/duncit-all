import { useMemo, useRef, useState } from 'react';
import { Stack } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import { DuncitButton } from '@duncit/buttons';
import { PageIntro } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import { useUserData } from '@duncit/user-context';
import InboxQueueTable from '../../inbox-page/InboxQueueTable';
import type { SocialAccount } from '../queries';
import { getManualTaskColumns } from './manualTaskColumns';
import ManualTaskDialog from './ManualTaskDialog';
import { SOCIAL_MANUAL_TASKS_TABLE, type SocialManualTask } from './manualTasks.queries';

/** Deleting a task is a manager's — the same roles the server allows (social.manualTask.resolver.ts). */
const DELETE_ROLES = new Set(['SUPER_ADMIN', 'CITY_ADMIN', 'MARKETING_MANAGER']);
const NO_VARIABLES: Record<string, string> = {};
const getRowId = (row: SocialManualTask) => row.id;

/**
 * Social Accounts › Tasks: what has to be done by hand in the Instagram app,
 * because Meta's API cannot (Highlights above all). Write the task, do it on
 * the phone, then mark it done or skipped so the team sees it was handled.
 */
export default function ManualTasksTab({ accounts }: Readonly<{ accounts: readonly SocialAccount[] }>) {
  const { t } = useTranslation();
  const { user } = useUserData();
  const canDelete = (user?.roles ?? []).some((role) => DELETE_ROLES.has(role));
  const columns = useMemo(() => getManualTaskColumns(t), [t]);
  const refetchRef = useRef<(() => void) | null>(null);
  // undefined: closed; null: a new task; a task: that task.
  const [open, setOpen] = useState<SocialManualTask | null | undefined>(undefined);

  return (
    <Stack spacing={2} data-testid="manual-tasks-tab">
      <PageIntro id="marketing.socialTasks" summary={t('marketing.socialTasks.intro')} dismissible />
      <InboxQueueTable<SocialManualTask>
        query={SOCIAL_MANUAL_TASKS_TABLE}
        field="socialManualTasksTable"
        variables={NO_VARIABLES}
        tableId="marketing-social-manual-tasks"
        ariaLabel={t('marketing.socialTasks.tableLabel')}
        emptyText={t('marketing.socialTasks.empty')}
        searchPlaceholder={t('marketing.socialTasks.search')}
        columns={columns}
        getRowId={getRowId}
        onOpen={setOpen}
        refetchRef={refetchRef}
        toolbarActions={
          <DuncitButton variant="contained" startIcon={<AddIcon />} onClick={() => setOpen(null)} data-testid="manual-task-new">
            {t('marketing.socialTasks.newTask')}
          </DuncitButton>
        }
      />
      <ManualTaskDialog task={open} accounts={accounts} canDelete={canDelete} onClose={() => setOpen(undefined)} onChanged={() => refetchRef.current?.()} />
    </Stack>
  );
}
