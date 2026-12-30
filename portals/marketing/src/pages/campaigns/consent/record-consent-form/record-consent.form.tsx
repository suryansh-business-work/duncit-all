import { useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Alert, Grid } from '@mui/material';
import { RhfSelect, RhfTextField } from '@duncit/forms';
import { FormActionsRow } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import { proofSourceText } from '../copy';
import { PROOF_SOURCES, type AskedAddress, type RecordConsentInput } from '../queries';
import { EMPTY_RECORD, recordConsentSchema, toRecordInput, type RecordConsentValues } from './record-consent.types';

interface Props {
  asked: AskedAddress;
  blocked: boolean;
  busy: boolean;
  errorMessage: string | null;
  /** Answers whether it was saved; a saved answer clears the form. */
  onSubmit: (input: RecordConsentInput) => Promise<boolean>;
}

/** Writing down a yes or no somebody gave the team, with what shows it. */
export default function RecordConsentForm({ asked, blocked, busy, errorMessage, onSubmit }: Readonly<Props>) {
  const { t } = useTranslation();
  const resolver = useMemo(() => zodResolver(recordConsentSchema(t, blocked)), [t, blocked]);
  const { control, handleSubmit, reset } = useForm<RecordConsentValues>({ defaultValues: EMPTY_RECORD, resolver });
  const answers = [
    { value: 'YES', label: t('marketing.campaigns.consent.answerYes'), disabled: blocked },
    { value: 'NO', label: t('marketing.campaigns.consent.answerNo') },
  ];
  const sources = PROOF_SOURCES.map((value) => ({ value, label: proofSourceText(t, value) }));

  const save = handleSubmit(async (values) => {
    if (await onSubmit(toRecordInput(values, asked))) reset(EMPTY_RECORD);
  });

  return (
    <form noValidate aria-label={t('marketing.campaigns.consent.record')} onSubmit={save}>
      <Grid container spacing={2}>
        {blocked && (
          <Grid size={12}>
            <Alert severity="warning">{t('marketing.campaigns.consent.blockedYes')}</Alert>
          </Grid>
        )}
        <Grid size={{ xs: 12, sm: 6 }}>
          <RhfSelect control={control} name="answer" options={answers} label={t('marketing.campaigns.consent.answer')} fullWidth />
        </Grid>
        <Grid size={{ xs: 12, sm: 6 }}>
          <RhfSelect control={control} name="proof_source" options={sources} label={t('marketing.campaigns.consent.proofSource')} fullWidth />
        </Grid>
        <Grid size={12}>
          <RhfTextField control={control} name="proof" label={t('marketing.campaigns.consent.proof')} hint={t('marketing.campaigns.consent.proofHint')} multiline minRows={2} fullWidth />
        </Grid>
        <FormActionsRow busy={busy} errorMessage={errorMessage} submitLabel={t('marketing.campaigns.consent.save')} />
      </Grid>
    </form>
  );
}
