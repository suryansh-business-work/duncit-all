import { useCallback, useMemo, useState } from 'react';
import { useMutation } from '@apollo/client/react';
import { Chip, Dialog, DialogTitle, Stack } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import { useDateFormat, useTranslation } from '@duncit/app-settings';
import { DuncitButton } from '@duncit/buttons';
import { notifySuccess } from '@duncit/dialogs';
import { actionsColumn, EM_DASH, type DuncitColumn } from '@duncit/table';
import { asShare, platformLabel, type Translate } from '../common/format';
import { reportFailure } from '../common/notify';
import RowsTable from '../common/RowsTable';
import { useReasonPrompt } from '../common/useReasonPrompt';
import { DELETE_CLICKSTREAM_RULE, SAVE_CLICKSTREAM_RULE, type ClickstreamConfig, type ClickstreamRule } from './queries';
import { RULE_SCOPES, RuleForm, SCOPE_LABEL, emptyRule, toRuleInput, toRuleValues, type RuleScope, type RuleValues } from './rule-form';
import { switchName } from './switch-names';
import { useClickstreamConfig } from './useClickstreamConfig';

const searchOf = (row: ClickstreamRule) => `${row.scope} ${row.match} ${row.match_label} ${row.reason}`;

const switchesText = (row: ClickstreamRule, t: Translate) =>
  row.features.map((one) => t(one.enabled ? 'analytics.clickstream.rules.on' : 'analytics.clickstream.rules.off', { vars: { key: switchName(t, one.key) } })).join(', ');

interface Props {
  config: ClickstreamConfig;
  canManage: boolean;
  /** The scopes this list shows and offers; all eight when left out. */
  scopes?: readonly RuleScope[];
  tableId: string;
}

/** Rules of some scopes: what each matches and changes, whether it is live now, and adding, editing and deleting them. */
export default function RulesManager({ config, canManage, scopes = RULE_SCOPES, tableId }: Readonly<Props>) {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat({ timeZoneAware: true });
  const { refetch } = useClickstreamConfig();
  const [editing, setEditing] = useState<RuleValues | null>(null);
  const [save, saving] = useMutation(SAVE_CLICKSTREAM_RULE);
  const [remove] = useMutation(DELETE_CLICKSTREAM_RULE);
  const { ask, dialog } = useReasonPrompt();
  const rows = useMemo(() => config.rules.filter((rule) => (scopes as readonly string[]).includes(rule.scope)), [config.rules, scopes]);

  const submit = async (values: RuleValues) => {
    try {
      await save({ variables: { input: toRuleInput(values) } });
      notifySuccess(t('analytics.clickstream.state.saved'));
      setEditing(null);
      await refetch();
    } catch (error) {
      reportFailure(t)(error);
    }
  };
  const askDelete = useCallback(
    (rule: ClickstreamRule) =>
      ask({
        title: t('analytics.clickstream.rules.deleteTitle', { vars: { match: rule.match_label || rule.match } }),
        confirmLabel: t('analytics.clickstream.action.delete'),
        onReason: async (reason) => {
          try {
            await remove({ variables: { id: rule.id, reason } });
            notifySuccess(t('analytics.clickstream.rules.deleted'));
            await refetch();
            return true;
          } catch (error) {
            reportFailure(t)(error);
            return false;
          }
        },
      }),
    [ask, remove, refetch, t]
  );

  const columns = useMemo<Array<DuncitColumn<ClickstreamRule>>>(() => {
    const scopeLabel = (scope: string) => (scope in SCOPE_LABEL ? t(SCOPE_LABEL[scope as RuleScope]) : scope);
    const base: Array<DuncitColumn<ClickstreamRule>> = [
      { field: 'scope', headerName: t('analytics.clickstream.rules.scope'), type: 'text', width: 130, cellRenderer: (row) => scopeLabel(row.scope) },
      { field: 'match', headerName: t('analytics.clickstream.rules.match'), type: 'text', flex: 1, minWidth: 150, cellRenderer: (row) => row.match_label || row.match },
      { field: 'platform', headerName: t('analytics.clickstream.col.platform'), type: 'text', width: 110, cellRenderer: (row) => (row.platform ? platformLabel(row.platform, t) : EM_DASH) },
      { field: 'features', headerName: t('analytics.clickstream.rules.switches'), type: 'text', flex: 1, minWidth: 180, sortable: false, filterable: false, cellRenderer: (row) => switchesText(row, t) },
      { field: 'sample_rate', headerName: t('analytics.clickstream.rules.sampleRate'), type: 'number', width: 110, cellRenderer: (row) => (row.sample_rate == null ? EM_DASH : asShare(row.sample_rate)) },
      {
        field: 'live',
        headerName: t('analytics.clickstream.rules.live'),
        type: 'boolean',
        width: 110,
        cellRenderer: (row) => <Chip size="small" color={row.live ? 'success' : 'default'} label={t(row.live ? 'analytics.clickstream.rules.liveNow' : 'analytics.clickstream.rules.notLive')} />,
      },
      { field: 'expires_at', headerName: t('analytics.clickstream.rules.expiresAt'), type: 'text', width: 170, cellRenderer: (row) => (row.expires_at ? formatDateTime(row.expires_at) : EM_DASH) },
    ];
    if (!canManage) return base;
    return [...base, actionsColumn<ClickstreamRule>({ onEdit: (row) => setEditing(toRuleValues(row)), onDelete: askDelete })];
  }, [t, canManage, formatDateTime, askDelete]);

  return (
    <Stack spacing={1.5}>
      <RowsTable
        tableId={tableId}
        rows={rows}
        columns={columns}
        getRowId={(row) => row.id}
        searchOf={searchOf}
        ariaLabel={t('analytics.clickstream.rules.title')}
        toolbarActions={
          canManage ? (
            <DuncitButton size="small" variant="contained" startIcon={<AddIcon />} onClick={() => setEditing(emptyRule(scopes[0]))} data-testid={`${tableId}-add`}>
              {t('analytics.clickstream.rules.add')}
            </DuncitButton>
          ) : undefined
        }
      />
      <Dialog open={editing !== null} onClose={() => setEditing(null)} fullWidth maxWidth="md" aria-labelledby="clickstream-rule-title">
        {editing && (
          <>
            <DialogTitle id="clickstream-rule-title">{t(editing.id ? 'analytics.clickstream.rules.edit' : 'analytics.clickstream.rules.add')}</DialogTitle>
            <RuleForm defaultValues={editing} switchKeys={config.switches.map((one) => one.key)} scopes={scopes} busy={saving.loading} onCancel={() => setEditing(null)} onSubmit={submit} />
          </>
        )}
      </Dialog>
      {dialog}
    </Stack>
  );
}
