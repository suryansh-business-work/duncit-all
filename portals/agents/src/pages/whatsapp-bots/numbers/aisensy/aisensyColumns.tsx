import { Chip, Stack, Typography } from '@mui/material';
import type { DuncitColumn, Translate } from '@duncit/table';
import { CopyButton } from '@duncit/ui';
import type { AisensyRow, NumberRow } from '../../queries';

const keyChip = (saved: boolean, savedLabel: string, missingLabel: string) => (
  <Chip size="small" variant="outlined" color={saved ? 'success' : 'warning'} label={saved ? savedLabel : missingLabel} />
);

function KeysCell({ account, t }: Readonly<{ account: AisensyRow | undefined; t: Translate }>) {
  if (!account) return null;
  return (
    <Stack spacing={0.5} sx={{ py: 0.5 }}>
      <Stack direction="row" spacing={0.5} useFlexGap sx={{ flexWrap: 'wrap' }}>
        {keyChip(account.has_api_key, t('agents.whatsappBots.aisensy.apiKeySet'), t('agents.whatsappBots.aisensy.apiKeyMissing'))}
        {keyChip(account.has_project_key, t('agents.whatsappBots.aisensy.projectKeySet'), t('agents.whatsappBots.aisensy.projectKeyMissing'))}
      </Stack>
      {account.is_default ? (
        <Typography variant="caption" sx={{ color: 'text.secondary' }}>
          {t('agents.whatsappBots.aisensy.defaultReadOnly')}
        </Typography>
      ) : null}
    </Stack>
  );
}

function WebhookCell({ url, t }: Readonly<{ url: string; t: Translate }>) {
  return (
    <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center', minWidth: 0 }}>
      <Typography variant="body2" noWrap title={url} sx={{ flex: 1, minWidth: 0, fontFamily: 'monospace' }}>
        {url}
      </Typography>
      <CopyButton
        text={url}
        label={t('agents.whatsappBots.aisensy.copyWebhook')}
        doneMessage={t('agents.whatsappBots.aisensy.webhookCopied')}
        failedMessage={t('agents.whatsappBots.aisensy.copyFailed')}
      />
    </Stack>
  );
}

function keysText(account: AisensyRow | undefined, t: Translate): string {
  if (!account) return '';
  const apiKey = account.has_api_key ? t('agents.whatsappBots.aisensy.apiKeySet') : t('agents.whatsappBots.aisensy.apiKeyMissing');
  const projectKey = account.has_project_key ? t('agents.whatsappBots.aisensy.projectKeySet') : t('agents.whatsappBots.aisensy.projectKeyMissing');
  return `${apiKey}, ${projectKey}`;
}

/** AiSensy's own columns: which keys each number has, and where its incoming-message webhook must point. */
export const aisensyColumns = (t: Translate, accounts: ReadonlyMap<string, AisensyRow>): DuncitColumn<NumberRow>[] => [
  {
    field: 'keys',
    headerName: t('agents.whatsappBots.aisensy.col.keys'),
    width: 240,
    type: 'text',
    sortable: false,
    filterable: false,
    valueGetter: (row) => keysText(accounts.get(row.key), t),
    cellRenderer: (row) => <KeysCell account={accounts.get(row.key)} t={t} />,
  },
  {
    field: 'webhook_url',
    headerName: t('agents.whatsappBots.aisensy.col.webhook'),
    flex: 1,
    minWidth: 280,
    type: 'text',
    sortable: false,
    cellRenderer: (row) => <WebhookCell url={row.webhook_url} t={t} />,
  },
];
