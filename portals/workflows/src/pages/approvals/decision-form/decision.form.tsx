import { useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Stack } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { RhfSelect, RhfTextField } from '@duncit/forms';
import { useTranslation } from '@duncit/shell';
import { answerInput, buildDecisionSchema, type DecisionFormProps, type DecisionValues } from './decision.types';

/** Yes or no to a request, and which option (RHF + Zod). */
export default function DecisionForm({ options, busy, onSubmit }: Readonly<DecisionFormProps>) {
  const { t } = useTranslation();
  const schema = useMemo(() => buildDecisionSchema({ options }, t), [options, t]);
  const { control, handleSubmit, setValue } = useForm<DecisionValues>({ defaultValues: { approve: true, choice: '', note: '' }, resolver: zodResolver(schema) });
  const send = (approve: boolean) => {
    setValue('approve', approve);
    return handleSubmit((values) => onSubmit(answerInput(values)))();
  };
  return (
    <Stack component="form" noValidate onSubmit={(event) => event.preventDefault()} spacing={1} data-testid="workflow-decision-form">
      {options.length ? <RhfSelect control={control} name="choice" label={t('workflows.approvals.choose')} options={options.map((option) => ({ value: option.key, label: option.label || option.key }))} /> : null}
      <RhfTextField control={control} name="note" label={t('workflows.approvals.note')} multiline minRows={2} />
      <Stack direction="row" spacing={1}>
        <DuncitButton variant="contained" onClick={() => send(true)} disabled={busy}>
          {t('workflows.approvals.approve')}
        </DuncitButton>
        <DuncitButton variant="outlined" color="error" onClick={() => send(false)} disabled={busy}>
          {t('workflows.approvals.reject')}
        </DuncitButton>
      </Stack>
    </Stack>
  );
}
