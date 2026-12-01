import { useId, useState } from 'react';
import { useMutation, useQuery } from '@apollo/client/react';
import { Box, Dialog, DialogActions, DialogContent, DialogTitle, Step, StepLabel, Stepper } from '@mui/material';
import type { MutationWaCreateBroadcastArgs } from '@duncit/gql-types';
import { DuncitButton } from '@duncit/buttons';
import { notifySuccess } from '@duncit/dialogs';
import { fireAndForget, logs } from '@duncit/logs';
import { useTranslation } from '@duncit/shell';
import type { WaSelection } from '@duncit/utils';
import { useWaAccountList } from '../../../components/wa-shared/useWaAccountList';
import { useWaAction } from '../../../components/wa-shared/useWaAction';
import WaAccountSelect from '../../../components/wa-shared/WaAccountSelect';
import { WA_OPS_STATUS, type WaOpsStatusData } from '../../../components/wa-shared/waOps.gql';
import { waBroadcastDefaults, WaBroadcastForm, type WaBroadcastValues } from '../../../forms/wa-broadcast';
import { WA_CREATE_BROADCAST } from '../waLeads.gql';
import CheckStep from './CheckStep';
import ConfirmStep from './ConfirmStep';

interface Props {
  open: boolean;
  selection: WaSelection;
  /** How many leads are picked, before anyone is left out. */
  count: number;
  onClose: () => void;
  onCreated: (id: string) => void;
}

const STEPS = [
  { key: 'message', labelKey: 'crmWaLeads.send.stepMessage' },
  { key: 'check', labelKey: 'crmWaLeads.send.stepCheck' },
  { key: 'confirm', labelKey: 'crmWaLeads.send.stepConfirm' },
] as const;

/** The steps of one bulk send. It is mounted while the dialog is open, so each opening starts fresh. */
function BulkSendSteps({ selection: picked, count: pickedCount, onClose, onCreated }: Readonly<Omit<Props, 'open'>>) {
  const { t } = useTranslation();
  const formId = useId();
  // Fixed for the whole dialog: who was checked is who is written to, whatever the table behind it does.
  const [{ selection, count }] = useState({ selection: picked, count: pickedCount });
  const [step, setStep] = useState(0);
  const [values, setValues] = useState<WaBroadcastValues>(waBroadcastDefaults);
  const [eligible, setEligible] = useState(0);
  const [agreed, setAgreed] = useState(false);
  const accounts = useWaAccountList();
  const [accountId, setAccountId] = useState<string | null>(null);
  const { run, saving, error } = useWaAction('WaBulkSend');
  const { data } = useQuery<WaOpsStatusData>(WA_OPS_STATUS, { fetchPolicy: 'cache-and-network' });
  const [create] = useMutation<{ waCreateBroadcast: { id: string; status: string } }, MutationWaCreateBroadcastArgs>(WA_CREATE_BROADCAST);
  const stopped = data?.waSafety.health === 'STOP';

  const submit = (start: boolean) =>
    run(start ? 'start' : 'draft', async () => {
      const res = await create({ variables: { input: { ...values, selection, start, ...(accountId ? { account_id: accountId } : {}) } } });
      const id = res.data?.waCreateBroadcast.id;
      if (!id) return;
      notifySuccess(start ? t('crmWaLeads.send.started') : t('crmWaLeads.send.drafted'));
      onClose();
      onCreated(id);
    });
  const save = (start: boolean) => fireAndForget(submit(start), logs.portal.crm, 'WaBulkSend', start ? 'start' : 'draft');

  return (
    <>
      <DialogTitle>{t('crmWaLeads.send.title', { count })}</DialogTitle>
      <DialogContent dividers>
        <Stepper activeStep={step} alternativeLabel sx={{ mb: 3 }}>
          {STEPS.map((item) => (
            <Step key={item.key}>
              <StepLabel>{t(item.labelKey)}</StepLabel>
            </Step>
          ))}
        </Stepper>
        {step === 0 && (
          <Box sx={{ mb: 2 }}>
            <WaAccountSelect
              label={t('crmWaGen.accounts.sendFrom')}
              accounts={accounts}
              value={accountId}
              anyLabel={t('crmWaGen.accounts.sendFromFirst')}
              onChange={setAccountId}
            />
          </Box>
        )}
        {step === 0 && (
          <WaBroadcastForm
            formId={formId}
            defaultValues={values}
            onSubmit={(next) => {
              setValues(next);
              setAgreed(false);
              setStep(1);
            }}
          />
        )}
        {step === 1 && <CheckStep selection={selection} text={values.text} accountId={accountId} onEligible={setEligible} />}
        {step === 2 && <ConfirmStep name={values.name} eligible={eligible} agreed={agreed} stopped={stopped} error={error} onAgree={setAgreed} />}
      </DialogContent>
      <DialogActions sx={{ flexWrap: 'wrap', gap: 1 }}>
        <DuncitButton onClick={onClose} disabled={saving} sx={{ mr: 'auto' }}>
          {t('shell.common.cancel')}
        </DuncitButton>
        {step > 0 && (
          <DuncitButton onClick={() => setStep(step - 1)} disabled={saving}>
            {t('crmWaLeads.send.back')}
          </DuncitButton>
        )}
        {step === 0 && (
          <DuncitButton type="submit" form={formId} variant="contained">
            {t('crmWaLeads.send.next')}
          </DuncitButton>
        )}
        {step === 1 && (
          <DuncitButton variant="contained" disabled={eligible === 0} onClick={() => setStep(2)}>
            {t('crmWaLeads.send.next')}
          </DuncitButton>
        )}
        {step === 2 && (
          <>
            <DuncitButton variant="outlined" disabled={saving} onClick={() => save(false)}>
              {t('crmWaLeads.send.saveDraft')}
            </DuncitButton>
            <DuncitButton variant="contained" loading={saving} disabled={!agreed || stopped || saving} onClick={() => save(true)}>
              {t('crmWaLeads.send.start', { count: eligible })}
            </DuncitButton>
          </>
        )}
      </DialogActions>
    </>
  );
}

/** Writes one message to many leads: the message, who gets it and who does not, then a clear yes. */
export default function BulkSendDialog({ open, ...rest }: Readonly<Props>) {
  return (
    <Dialog
      open={open}
      // A stray click beside the dialog must not throw a written message away.
      onClose={(_, reason) => {
        if (reason !== 'backdropClick') rest.onClose();
      }}
      fullWidth
      maxWidth="md"
      data-testid="wa-bulk-send"
    >
      <BulkSendSteps {...rest} />
    </Dialog>
  );
}
