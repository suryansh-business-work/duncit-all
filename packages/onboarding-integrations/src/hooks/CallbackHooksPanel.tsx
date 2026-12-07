import { useState } from 'react';
import { useMutation, useQuery } from '@apollo/client/react';
import { Alert, Dialog, DialogContent, DialogTitle, Stack, Typography } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import { DuncitButton } from '@duncit/buttons';
import { notifyError, notifySuccess, useConfirm } from '@duncit/dialogs';
import { QueryGuard } from '@duncit/ui';

import { useTranslation } from '../i18n';
import {
  DELETE_ONBOARDING_CALLBACK_HOOK,
  ONBOARDING_API_CATALOGUE,
  ONBOARDING_CALLBACK_HOOKS,
  SAVE_ONBOARDING_CALLBACK_HOOK,
  TEST_ONBOARDING_CALLBACK_HOOK,
} from '../queries';
import type { ApiCatalogue, CallbackHook, Delivery } from '../types';
import KeyRevealDialog from '../KeyRevealDialog';
import HookCard from './HookCard';
import DeliveriesTable from './DeliveriesTable';
import { CallbackHookForm, type CallbackHookValues } from './callback-hook-form';

/** What signs each POST, named from the server so the docs never drift from the code. */
const SIGNATURE_HEADER = 'x-duncit-signature';
const IDEMPOTENCY_HEADER = 'x-duncit-idempotency-key';
const errorText = (error: unknown, fallback: string) => (error instanceof Error && error.message ? error.message : fallback);

/**
 * Signed callback hooks a partner registers for onboarding events, and every
 * delivery with its attempts. The signing secret is shown once on create.
 */
export default function CallbackHooksPanel() {
  const { t } = useTranslation();
  const confirm = useConfirm();
  const ns = 'onboardingIntegrations.hooks';
  const refetchQueries = [{ query: ONBOARDING_CALLBACK_HOOKS }];
  const { data, loading, error } = useQuery<{ onboardingCallbackHooks: CallbackHook[] }>(ONBOARDING_CALLBACK_HOOKS);
  const { data: catalogue } = useQuery<{ onboardingApiCatalogue: ApiCatalogue }>(ONBOARDING_API_CATALOGUE);
  const [save] = useMutation<{ saveOnboardingCallbackHook: { secret: string | null } }>(SAVE_ONBOARDING_CALLBACK_HOOK, { refetchQueries });
  const [remove] = useMutation(DELETE_ONBOARDING_CALLBACK_HOOK, { refetchQueries });
  const [test] = useMutation<{ testOnboardingCallbackHook: Delivery }>(TEST_ONBOARDING_CALLBACK_HOOK);
  const [editing, setEditing] = useState<CallbackHook | 'new' | null>(null);
  const [secret, setSecret] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const events = catalogue?.onboardingApiCatalogue.events ?? [];
  const hooks = data?.onboardingCallbackHooks ?? [];

  const onSave = async (values: CallbackHookValues, id: string | undefined) => {
    try {
      const result = await save({ variables: { input: { ...values, id } } });
      setEditing(null);
      const shown = result.data?.saveOnboardingCallbackHook.secret ?? null;
      if (shown) setSecret(shown);
      else notifySuccess(t('onboardingIntegrations.saved'));
    } catch (caught) {
      notifyError(errorText(caught, t('onboardingIntegrations.saveFailed')));
    }
  };

  const onTest = async (hook: CallbackHook) => {
    try {
      const result = await test({ variables: { id: hook.id } });
      const delivery = result.data?.testOnboardingCallbackHook;
      if (delivery?.status === 'SUCCESS') notifySuccess(t(`${ns}.testOk`));
      else notifyError(t(`${ns}.testFailed`, { vars: { error: delivery?.last_error ?? '' } }));
    } catch (caught) {
      notifyError(t(`${ns}.testFailed`, { vars: { error: errorText(caught, '') } }));
    }
    setRefreshKey((key) => key + 1);
  };

  const onDelete = async (hook: CallbackHook) => {
    if (!(await confirm({ title: t(`${ns}.deleteTitle`), message: t(`${ns}.deleteBody`), confirmLabel: t(`${ns}.delete`), destructive: true }))) return;
    try {
      await remove({ variables: { id: hook.id } });
      notifySuccess(t('onboardingIntegrations.saved'));
    } catch (caught) {
      notifyError(errorText(caught, t('onboardingIntegrations.saveFailed')));
    }
  };

  return (
    <QueryGuard loading={loading && !data} error={error}>
      <Stack spacing={2}>
        <Alert severity="info">{t(`${ns}.signing`, { vars: { signature: SIGNATURE_HEADER, idempotency: IDEMPOTENCY_HEADER } })}</Alert>
        {hooks.length === 0 && <Typography sx={{ color: 'text.secondary' }}>{t(`${ns}.none`)}</Typography>}
        {hooks.map((hook) => (
          <HookCard key={hook.id} hook={hook} onEdit={setEditing} onTest={onTest} onDelete={onDelete} />
        ))}
        <DuncitButton variant="contained" startIcon={<AddIcon />} onClick={() => setEditing('new')} sx={{ alignSelf: 'flex-start' }} data-testid="add-hook">
          {t(`${ns}.add`)}
        </DuncitButton>
        <Typography variant="subtitle1" component="h2" sx={{ fontWeight: 700, pt: 2 }}>
          {t(`${ns}.deliveries`)}
        </Typography>
        <DeliveriesTable events={events} refreshKey={refreshKey} />
      </Stack>
      <Dialog open={editing !== null} onClose={() => setEditing(null)} aria-labelledby="oi-hook-title" fullWidth maxWidth="sm">
        <DialogTitle id="oi-hook-title">{t(editing === 'new' ? 'onboardingIntegrations.hookForm.titleNew' : 'onboardingIntegrations.hookForm.titleEdit')}</DialogTitle>
        <DialogContent>
          {editing !== null && (
            <CallbackHookForm
              hook={editing === 'new' ? null : editing}
              events={events}
              onSubmit={(values) => onSave(values, editing === 'new' ? undefined : editing.id)}
              onCancel={() => setEditing(null)}
            />
          )}
        </DialogContent>
      </Dialog>
      <KeyRevealDialog value={secret} kind="secret" onClose={() => setSecret(null)} />
    </QueryGuard>
  );
}
