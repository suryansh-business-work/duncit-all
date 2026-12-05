import { useCallback, useMemo, useState } from 'react';
import { useQuery } from '@apollo/client/react';
import { Stack } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutlined';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import FactCheckOutlinedIcon from '@mui/icons-material/FactCheckOutlined';
import SmartToyOutlinedIcon from '@mui/icons-material/SmartToyOutlined';
import { useTranslation } from '@duncit/app-settings';
import { DuncitButton } from '@duncit/buttons';
import { ConfirmDialog } from '@duncit/dialogs';
import { fireAndForget, logs } from '@duncit/logs';
import type { Translate } from '@duncit/table';
import { QueryGuard, type ActionsMenuItem } from '@duncit/ui';
import { AisensyNumberForm } from '../../../../forms/aisensy-number';
import { AGENTS_AISENSY_NUMBERS, type AisensyRow, type NumberRow } from '../../queries';
import BotsOnNumberDialog from '../BotsOnNumberDialog';
import NumbersBanner from '../NumbersBanner';
import NumbersTable from '../NumbersTable';
import { useNumbersOverview } from '../useNumbersOverview';
import { aisensyColumns } from './aisensyColumns';
import CheckNumberDialog from './CheckNumberDialog';
import { useAisensyActions } from './useAisensyActions';

const LOG_PAGE = 'AisensyNumbers';
const NO_ACCOUNTS: AisensyRow[] = [];

/**
 * AiSensy's numbers: the Tech-portal main number (read-only here) and the ones added in this portal, each
 * with its keys, its webhook and the bots on it. Add, edit, check and remove from here.
 */
export default function AisensyNumbersTab() {
  const { t } = useTranslation();
  const numbers = useNumbersOverview('AISENSY');
  const accountsQuery = useQuery(AGENTS_AISENSY_NUMBERS, { fetchPolicy: 'cache-and-network' });
  const { refetch: rereadAccounts } = accountsQuery;
  const { refetch: rereadNumbers } = numbers;
  const accounts = accountsQuery.data?.aisensyNumbers ?? NO_ACCOUNTS;
  const byKey = useMemo(() => new Map(accounts.map((account) => [account.key, account])), [accounts]);
  const changed = useCallback(() => {
    rereadNumbers();
    fireAndForget(rereadAccounts(), logs.portal.agents, LOG_PAGE, 'refetch');
  }, [rereadNumbers, rereadAccounts]);
  const actions = useAisensyActions(changed);
  const { check } = actions;
  const [editing, setEditing] = useState<{ number: AisensyRow | null } | null>(null);
  const [removing, setRemoving] = useState<NumberRow | null>(null);
  const [botsKey, setBotsKey] = useState<string | null>(null);

  const extraColumns = useCallback((tr: Translate) => aisensyColumns(tr, byKey), [byKey]);
  const actionsOf = useCallback(
    (row: NumberRow): ActionsMenuItem[] => {
      const account = byKey.get(row.key);
      const editable = account && !account.is_default ? account : null;
      return [
        { key: 'bots', label: t('agents.whatsappBots.numbers.botsOn'), icon: <SmartToyOutlinedIcon fontSize="small" />, onClick: () => setBotsKey(row.key) },
        { key: 'check', label: t('agents.whatsappBots.aisensy.check'), icon: <FactCheckOutlinedIcon fontSize="small" />, onClick: () => fireAndForget(check(row.key), logs.portal.agents, LOG_PAGE, 'check') },
        { key: 'edit', label: t('shell.common.edit'), icon: <EditOutlinedIcon fontSize="small" />, hidden: !editable, onClick: () => setEditing({ number: editable }) },
        { key: 'remove', label: t('agents.whatsappBots.aisensy.remove'), icon: <DeleteOutlineIcon fontSize="small" />, hidden: !editable, destructive: true, onClick: () => setRemoving(row) },
      ];
    },
    [byKey, check, t],
  );

  const editKey = editing?.number?.key ?? null;
  const removeKey = removing?.key ?? '';
  const submit = async (values: Parameters<typeof actions.save>[0]) => {
    if (await actions.save(values, editKey)) setEditing(null);
  };
  const confirmRemove = async () => {
    if (await actions.remove(removeKey)) setRemoving(null);
  };

  return (
    <Stack spacing={2} data-testid="agents-aisensy-numbers">
      <QueryGuard loading={numbers.loading || (accountsQuery.loading && !accountsQuery.data)} error={numbers.error ?? (accountsQuery.data ? undefined : accountsQuery.error)}>
        {numbers.overview ? (
          <Stack spacing={2}>
            <NumbersBanner provider="AISENSY" eventsEnabled={numbers.overview.events_enabled} webhookSecretSet={numbers.overview.webhook_secret_set} />
            <NumbersTable
              provider="AISENSY"
              rows={numbers.rows}
              extraColumns={extraColumns}
              actionsOf={actionsOf}
              toolbarActions={
                <DuncitButton variant="contained" startIcon={<AddIcon />} onClick={() => setEditing({ number: null })}>
                  {t('agents.whatsappBots.aisensy.add')}
                </DuncitButton>
              }
            />
          </Stack>
        ) : null}
      </QueryGuard>
      <AisensyNumberForm open={!!editing} number={editing?.number ?? null} submitting={actions.saving} onClose={() => setEditing(null)} onSubmit={submit} />
      <CheckNumberDialog result={actions.checked} onClose={actions.clearCheck} />
      <ConfirmDialog
        open={!!removing}
        title={t('agents.whatsappBots.aisensy.removeTitle', { vars: { number: removing?.label ?? '' } })}
        message={t('agents.whatsappBots.aisensy.removeMessage')}
        confirmLabel={t('agents.whatsappBots.aisensy.remove')}
        destructive
        busy={actions.removing}
        onClose={() => setRemoving(null)}
        onConfirm={() => fireAndForget(confirmRemove(), logs.portal.agents, LOG_PAGE, 'remove')}
      />
      <BotsOnNumberDialog provider="AISENSY" number={numbers.rows.find((row) => row.key === botsKey) ?? null} onClose={() => setBotsKey(null)} onChanged={rereadNumbers} />
    </Stack>
  );
}
