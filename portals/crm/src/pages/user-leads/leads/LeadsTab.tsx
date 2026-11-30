import { useCallback, useState } from 'react';
import { useNavigate } from 'react-router';
import { Alert, Badge, Stack } from '@mui/material';
import FilterAltIcon from '@mui/icons-material/FilterAlt';
import { DuncitButton } from '@duncit/buttons';
import { SelectRowsDialog } from '@duncit/forms';
import { notifySuccess } from '@duncit/dialogs';
import { fireAndForget, logs } from '@duncit/logs';
import { useTranslation } from '@duncit/shell';
import { waRuleCount } from '@duncit/utils';
import WaAiTaggingBar from '../../../components/wa-shared/WaAiTagging';
import DeleteLeadsDialog, { type DeleteRows } from '../DeleteLeadsDialog';
import FilterDrawer from '../filter/FilterDrawer';
import FilterSummary from '../filter/FilterSummary';
import LeadsTable from '../LeadsTable';
import BulkSendDialog from '../send/BulkSendDialog';
import type { LeadRow } from '../waLeads.gql';
import BulkEditDialog from './BulkEditDialog';
import LeadBulkBar from './LeadBulkBar';
import { quickAllowed } from './leadsView';
import LeadsToolbar from './LeadsToolbar';
import QuickChips from './QuickChips';
import { useLeadsTab } from './useLeadsTab';

type Panel = 'filter' | 'edit' | 'send' | 'rows' | null;

/** The leads table with its advanced filter, quick chips and what can be done with many leads at once. */
export default function LeadsTab({ onChanged }: Readonly<{ onChanged: () => void }>) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const tab = useLeadsTab(onChanged);
  const { view, picked, tagging } = tab;
  const [panel, setPanel] = useState<Panel>(null);
  const [deleteIds, setDeleteIds] = useState<string[]>([]);
  const [deleteRows, setDeleteRows] = useState<DeleteRows | null>(null);
  // Ticked rows go by id; a row range or "all matching" goes as the selection itself.
  const askDelete = () => {
    if (picked.range || picked.all) setDeleteRows({ selection: picked.selection, count: picked.count });
    else setDeleteIds(picked.ids);
  };
  const close = () => setPanel(null);

  const onEdit = useCallback((lead: LeadRow) => navigate(`/user-leads/${lead.id}?selectedtab=edit`), [navigate]);
  const onDelete = useCallback((lead: LeadRow) => setDeleteIds([lead.id]), []);

  return (
    <Stack spacing={1.5} data-testid="wa-leads-tab">
      <Stack direction="row" spacing={1} useFlexGap sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
        <Badge badgeContent={waRuleCount(view.filter)} color="primary">
          <DuncitButton size="small" variant="outlined" startIcon={<FilterAltIcon />} onClick={() => setPanel('filter')}>
            {t('crmWaLeads.filter.open')}
          </DuncitButton>
        </Badge>
        <QuickChips active={view.quick} allowed={quickAllowed(view.filter)} onToggle={view.toggle} />
      </Stack>
      <FilterSummary
        filter={view.filter}
        listName={view.listId && (tab.listName || t('crmWaLeads.filter.unknownList'))}
        facets={tab.facets}
        onChange={view.setFilter}
        onCloseList={() => view.setListId('')}
        onClear={view.clear}
      />
      {tab.error && (
        <Alert severity="error" onClose={tab.clearError} closeText={t('shell.common.close')}>
          {tab.error}
        </Alert>
      )}
      <WaAiTaggingBar tagging={tagging} />
      <LeadBulkBar
        picked={picked}
        tagging={tagging.saving || tagging.running}
        exporting={tab.exporting}
        onEdit={() => setPanel('edit')}
        onTag={() => fireAndForget(tagging.start({ mode: 'LEADS', selection: picked.selection }), logs.portal.crm, 'WaLeads', 'tag')}
        onSend={() => setPanel('send')}
        onExport={() => fireAndForget(tab.exportView(), logs.portal.crm, 'WaLeads', 'export')}
        onDelete={askDelete}
        onSelectRows={() => setPanel('rows')}
      />
      <LeadsTable
        fetchRows={tab.fetchRows}
        refetchRef={tab.refetchRef}
        facets={tab.facets}
        toolbarActions={<LeadsToolbar onChanged={tab.reload} />}
        filtered={view.scope.advanced !== null || view.listId !== ''}
        onSelect={picked.onSelect}
        clearRef={picked.clearRef}
        onQueryChange={picked.onQueryChange}
        onRowClick={(id) => navigate(`/user-leads/${id}`)}
        onEdit={onEdit}
        onDelete={onDelete}
      />
      <FilterDrawer
        open={panel === 'filter'}
        filter={view.filter}
        listId={view.listId}
        facets={tab.facets}
        onClose={close}
        onApply={(filter) => {
          view.setFilter(filter);
          close();
        }}
      />
      <BulkEditDialog
        open={panel === 'edit'}
        selection={picked.selection}
        count={picked.count}
        lists={tab.manualOptions}
        suggestions={tab.suggestions}
        onClose={close}
        onSaved={tab.reload}
      />
      <BulkSendDialog
        open={panel === 'send'}
        selection={picked.selection}
        count={picked.count}
        onClose={close}
        onCreated={(id) => {
          picked.clear();
          navigate(`/user-leads/broadcasts/${id}`);
        }}
      />
      <SelectRowsDialog open={panel === 'rows'} total={picked.total} t={t} onClose={close} onSelect={picked.selectRows} />
      <DeleteLeadsDialog
        ids={deleteIds}
        rows={deleteRows}
        onClose={() => {
          setDeleteIds([]);
          setDeleteRows(null);
        }}
        onDeleted={(count) => {
          notifySuccess(t('crmWaLeads.table.deleted', { count }));
          picked.clear();
          tab.reload();
        }}
      />
    </Stack>
  );
}
