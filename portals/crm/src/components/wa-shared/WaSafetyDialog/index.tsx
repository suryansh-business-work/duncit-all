import { useState } from 'react';
import { useMutation, useQuery } from '@apollo/client/react';
import { Alert, Box, Dialog, DialogContent, DialogContentText, DialogTitle, Stack, Typography } from '@mui/material';
import type { MutationWaSaveSafetyArgs } from '@duncit/gql-types';
import { notify } from '@duncit/dialogs';
import { fireAndForget, logs } from '@duncit/logs';
import { useTranslation } from '@duncit/shell';
import { QueryGuard } from '@duncit/ui';
import { WaSafetyForm, type WaSafetyFormValues } from '../../../forms/wa-safety';
import { reasonText } from '../reasonText';
import { useWaAccountList } from '../useWaAccountList';
import { useWaAction } from '../useWaAction';
import WaAccountSelect from '../WaAccountSelect';
import { WA_OPS_STATUS, WA_SAFETY, WA_SAVE_SAFETY, type WaSafetyView } from '../waOps.gql';
import UsageBars from './UsageBars';

interface Props {
  open: boolean;
  onClose: () => void;
}

/** Only what the form edits; the rest of WaSafety is today's use. */
const toValues = (s: WaSafetyView): WaSafetyFormValues => ({
  daily_limit: s.daily_limit,
  hourly_limit: s.hourly_limit,
  new_contacts_daily_limit: s.new_contacts_daily_limit,
  min_gap_seconds: s.min_gap_seconds,
  max_gap_seconds: s.max_gap_seconds,
  send_from: s.send_from,
  send_until: s.send_until,
  cooldown_days: s.cooldown_days,
  max_consecutive_failures: s.max_consecutive_failures,
  check_numbers: s.check_numbers,
  opt_out_keywords: s.opt_out_keywords,
  opt_out_footer: s.opt_out_footer,
  auto_pause: s.auto_pause,
  sync_messages: s.sync_messages,
});

function SafetyBody({ safety, onClose }: Readonly<{ safety: WaSafetyView; onClose: () => void }>) {
  const { t } = useTranslation();
  const { run, saving, error } = useWaAction('WaSafetyDialog');
  const [save] = useMutation<{ waSaveSafety: WaSafetyView }, MutationWaSaveSafetyArgs>(WA_SAVE_SAFETY, { refetchQueries: [WA_OPS_STATUS] });

  const submit = async (input: WaSafetyFormValues) => {
    const ok = await run('save', () => save({ variables: { input } }));
    if (!ok) return;
    notify(t('crmWaGen.safety.saved'), 'success');
    onClose();
  };

  return (
    <Stack spacing={2.5}>
      <UsageBars safety={safety} />
      {safety.reasons.length > 0 ? (
        <Alert severity={safety.health === 'STOP' ? 'error' : 'warning'} data-testid="wa-safety-warnings">
          <Typography variant="body2" sx={{ fontWeight: 700 }}>
            {t('crmWaGen.safety.warningsTitle')}
          </Typography>
          <Box component="ul" sx={{ m: 0, pl: 2.5 }}>
            {safety.reasons.map((code) => (
              <li key={code}>{reasonText(t, code)}</li>
            ))}
          </Box>
        </Alert>
      ) : null}
      <Alert severity="info">{t('crmWaGen.safety.recommended')}</Alert>
      <WaSafetyForm
        initial={toValues(safety)}
        saving={saving}
        error={error}
        onSubmit={(values) => fireAndForget(submit(values), logs.portal.crm, 'WaSafetyDialog', 'submit')}
        onCancel={onClose}
      />
    </Stack>
  );
}

/** Sending limits: today's use, what limits sending now, and every limit in one form. */
export default function WaSafetyDialog({ open, onClose }: Readonly<Props>) {
  const { t } = useTranslation();
  const accounts = useWaAccountList();
  const [accountId, setAccountId] = useState<string | null>(null);
  const { data, loading, error } = useQuery<{ waSafety: WaSafetyView }>(WA_SAFETY, {
    variables: { account_id: accountId },
    skip: !open,
    fetchPolicy: 'network-only',
  });
  const safety = data?.waSafety;
  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="sm" aria-labelledby="wa-safety-title">
      <DialogTitle id="wa-safety-title">{t('crmWaGen.safety.title')}</DialogTitle>
      <DialogContent>
        <DialogContentText sx={{ mb: 2 }}>{t('crmWaGen.safety.intro')}</DialogContentText>
        <Box sx={{ mb: 2 }}>
          <WaAccountSelect
            label={t('crmWaGen.accounts.limitsOf')}
            accounts={accounts}
            value={accountId}
            anyLabel={t('crmWaGen.accounts.sendFromFirst')}
            onChange={setAccountId}
          />
        </Box>
        <QueryGuard loading={loading && !safety} error={safety ? undefined : error} notFound={open && !safety}>
          {() => (safety ? <SafetyBody safety={safety} onClose={onClose} /> : null)}
        </QueryGuard>
      </DialogContent>
    </Dialog>
  );
}
