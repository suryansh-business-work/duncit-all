import { useWatch, type Control } from 'react-hook-form';
import { Alert } from '@mui/material';
import type { IntelEntryOption } from '@duncit/gql-types';
import { useTranslation } from '@duncit/app-settings';
import { RhfSelect } from '@duncit/forms';
import { ENV_LABEL_KEYS } from '../../../../components/sources';
import { GMAIL_OAUTH_ENTRY, type ConnectorKind, type ConnectorValues } from '../connector-form/connector-form.types';

type Ctl = Control<ConnectorValues, unknown, unknown>;

const HINT_KEYS: Partial<Record<ConnectorKind, string>> = {
  MONGODB: 'intel.settings.connectors.connectionHint.MONGODB',
  MCP: 'intel.settings.connectors.connectionHint.MCP',
};

interface Props {
  kind: ConnectorKind;
  control: Ctl;
  entries: readonly IntelEntryOption[];
  /** The connected mailbox's address, for a Gmail connector made with Google. */
  accountLabel: string;
}

/**
 * Where a connector's credentials come from, then its environment. A built-in
 * source (production's or staging's database, Duncit MCP) is connected by the
 * server, so its card only says which one it is; a Gmail account connected
 * with Google is not an environment at all; anything else is a Tech portal
 * entry picked by name.
 */
export default function CredentialsFields({ kind, control, entries, accountLabel }: Readonly<Props>) {
  const { t } = useTranslation();
  const entryId = String(useWatch({ control, name: 'env_entry_id' }) ?? '');
  const accountId = useWatch({ control, name: 'config.account_id' });
  const envLabel = (env: string) => t(ENV_LABEL_KEYS[env] ?? 'intel.env.STAGING');

  if (kind === 'GMAIL' && (entryId === GMAIL_OAUTH_ENTRY || accountId)) return <Alert severity="info">{t('intel.settings.gmail.account', { vars: { email: accountLabel } })}</Alert>;
  const builtin = entries.find((e) => e.builtin && e.id === entryId);
  if (builtin) return <Alert severity="info">{t('intel.settings.connectors.builtinSource', { vars: { name: builtin.name, environment: envLabel(builtin.environment ?? 'STAGING') } })}</Alert>;

  const options = entries.filter((e) => !e.builtin).map((e) => ({ value: e.id, label: e.is_default ? t('intel.settings.entryDefault', { vars: { name: e.name } }) : e.name }));
  const hintKey = HINT_KEYS[kind];
  const envs = kind === 'MONGODB' ? ['STAGING', 'PRODUCTION'] : ['STAGING', 'PRODUCTION', 'BOTH'];
  return (
    <>
      {options.length === 0 && <Alert severity="warning">{t('intel.settings.connectors.noEntries')}</Alert>}
      <RhfSelect
        control={control}
        name="env_entry_id"
        label={hintKey ? t('intel.settings.connectors.connection') : t('intel.settings.connectors.entry')}
        hint={hintKey ? t(hintKey) : t('intel.settings.connectors.entryHint')}
        options={options}
      />
      <RhfSelect
        control={control}
        name="environment"
        label={t('intel.settings.connectors.environment')}
        hint={kind === 'MONGODB' ? t('intel.settings.connectors.mongoOneEnv') : t('intel.settings.connectors.environmentHint')}
        options={envs.map((e) => ({ value: e, label: envLabel(e) }))}
      />
    </>
  );
}
