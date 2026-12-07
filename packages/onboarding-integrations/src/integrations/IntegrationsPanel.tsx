import { useState } from 'react';
import { useMutation, useQuery } from '@apollo/client/react';
import { Dialog, DialogContent, DialogTitle, Stack, Typography } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import { DuncitButton } from '@duncit/buttons';
import { notifyError, notifySuccess, useConfirm } from '@duncit/dialogs';
import { QueryGuard } from '@duncit/ui';

import { useTranslation } from '../i18n';
import {
  CREATE_ONBOARDING_API_CLIENT,
  ONBOARDING_API_CATALOGUE,
  ONBOARDING_INTEGRATIONS,
  REVOKE_ONBOARDING_API_CLIENT,
  ROTATE_ONBOARDING_API_KEY,
  UPDATE_ONBOARDING_INTEGRATION,
} from '../queries';
import type { ApiCatalogue, Integration } from '../types';
import KeyRevealDialog from '../KeyRevealDialog';
import IntegrationRow from './IntegrationRow';
import { ApiClientForm, type ApiClientValues } from './api-client-form';

type WithKey = { raw_key: string; integration: Integration };
const errorText = (error: unknown, fallback: string) => (error instanceof Error && error.message ? error.message : fallback);

/**
 * The built-in channels (website, OpenWA, email, MCP) and the partner API
 * clients. A client's key is shown once on create and on rotate; the server
 * keeps only its hash.
 */
export default function IntegrationsPanel() {
  const { t } = useTranslation();
  const confirm = useConfirm();
  const ns = 'onboardingIntegrations.integrations';
  const refetchQueries = [{ query: ONBOARDING_INTEGRATIONS }];
  const { data, loading, error } = useQuery<{ onboardingIntegrations: Integration[] }>(ONBOARDING_INTEGRATIONS);
  const { data: catalogue } = useQuery<{ onboardingApiCatalogue: ApiCatalogue }>(ONBOARDING_API_CATALOGUE);
  const [update] = useMutation(UPDATE_ONBOARDING_INTEGRATION, { refetchQueries });
  const [create] = useMutation<{ createOnboardingApiClient: WithKey }>(CREATE_ONBOARDING_API_CLIENT, { refetchQueries });
  const [rotate] = useMutation<{ rotateOnboardingApiKey: WithKey }>(ROTATE_ONBOARDING_API_KEY, { refetchQueries });
  const [revoke] = useMutation(REVOKE_ONBOARDING_API_CLIENT, { refetchQueries });
  const [adding, setAdding] = useState(false);
  const [revealed, setRevealed] = useState<string | null>(null);

  const rows = data?.onboardingIntegrations ?? [];
  const builtIns = rows.filter((row) => row.kind !== 'API_CLIENT');
  const clients = rows.filter((row) => row.kind === 'API_CLIENT');

  const run = async (work: () => Promise<unknown>) => {
    try {
      await work();
      notifySuccess(t('onboardingIntegrations.saved'));
    } catch (caught) {
      notifyError(errorText(caught, t('onboardingIntegrations.saveFailed')));
    }
  };

  const onToggle = (row: Integration, enabled: boolean) => run(() => update({ variables: { key: row.key, input: { enabled } } }));

  const onRotate = async (row: Integration) => {
    if (!(await confirm({ title: t(`${ns}.rotateTitle`), message: t(`${ns}.rotateBody`), confirmLabel: t(`${ns}.rotate`), destructive: true }))) return;
    await run(async () => {
      const result = await rotate({ variables: { key: row.key } });
      setRevealed(result.data?.rotateOnboardingApiKey.raw_key ?? null);
    });
  };

  const onRevoke = async (row: Integration) => {
    if (!(await confirm({ title: t(`${ns}.revokeTitle`), message: t(`${ns}.revokeBody`), confirmLabel: t(`${ns}.revoke`), destructive: true }))) return;
    await run(() => revoke({ variables: { key: row.key } }));
  };

  const onCreate = async (values: ApiClientValues) => {
    try {
      const result = await create({ variables: { input: values } });
      setAdding(false);
      setRevealed(result.data?.createOnboardingApiClient.raw_key ?? null);
    } catch (caught) {
      notifyError(errorText(caught, t('onboardingIntegrations.saveFailed')));
    }
  };

  const section = (title: string, list: Integration[], empty?: string) => (
    <Stack spacing={1} component="section" aria-label={title}>
      <Typography variant="subtitle1" component="h2" sx={{ fontWeight: 700 }}>
        {title}
      </Typography>
      {list.length === 0 && empty ? <Typography sx={{ color: 'text.secondary' }}>{empty}</Typography> : null}
      {list.map((row) => (
        <IntegrationRow key={row.key} integration={row} onToggle={onToggle} onRotate={onRotate} onRevoke={onRevoke} />
      ))}
    </Stack>
  );

  return (
    <QueryGuard loading={loading && !data} error={error}>
      <Stack spacing={3}>
        {section(t(`${ns}.builtIn`), builtIns)}
        {section(t(`${ns}.clients`), clients, t(`${ns}.noClients`))}
        <DuncitButton variant="contained" startIcon={<AddIcon />} onClick={() => setAdding(true)} sx={{ alignSelf: 'flex-start' }} data-testid="add-api-client">
          {t(`${ns}.add`)}
        </DuncitButton>
      </Stack>
      <Dialog open={adding} onClose={() => setAdding(false)} aria-labelledby="oi-client-title" fullWidth maxWidth="sm">
        <DialogTitle id="oi-client-title">{t('onboardingIntegrations.clientForm.title')}</DialogTitle>
        <DialogContent>
          <ApiClientForm scopes={catalogue?.onboardingApiCatalogue.scopes ?? []} onSubmit={onCreate} onCancel={() => setAdding(false)} />
        </DialogContent>
      </Dialog>
      <KeyRevealDialog value={revealed} kind="key" onClose={() => setRevealed(null)} />
    </QueryGuard>
  );
}
