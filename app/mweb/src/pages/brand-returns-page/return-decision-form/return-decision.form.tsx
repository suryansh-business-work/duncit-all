import { useMemo } from 'react';
import { useForm, type Resolver } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Stack } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { DECISION_NOTE_MAX, makeReturnDecisionSchema, returnDecisionDefaults, type ReturnDecision } from '@duncit/forms/schemas';
import RhfTextField from '../../../forms/components/RhfTextField';
import { fallbackT, type Translate } from '../../../i18n/fallback';
import { useTranslation } from '../../../i18n/useTranslation';
import type { ReturnDecisionFormProps, ReturnDecisionFormValues } from './return-decision.types';

/** The decision note rules — @duncit/forms', the same the native sheet and the server hold (a reason is needed to reject). */
export const makeReturnDecisionFormSchema = (decision: ReturnDecision, t: Translate = fallbackT) => makeReturnDecisionSchema(t, decision);

/** Approve or reject a return with a note for the buyer (React Hook Form + Zod). Native twin: ReturnDecisionForm. */
export default function ReturnDecisionForm({ decision, busy, onSubmit, onCancel }: Readonly<ReturnDecisionFormProps>) {
  const { t } = useTranslation();
  const schema = useMemo(() => makeReturnDecisionFormSchema(decision, t), [t, decision]);
  const { control, handleSubmit } = useForm<ReturnDecisionFormValues, unknown, ReturnDecisionFormValues>({
    defaultValues: returnDecisionDefaults,
    resolver: zodResolver(schema) as unknown as Resolver<ReturnDecisionFormValues, unknown, ReturnDecisionFormValues>,
    mode: 'onTouched',
  });
  const reject = decision === 'reject';
  return (
    <Stack component="form" noValidate spacing={1.5} onSubmit={handleSubmit(onSubmit)} data-testid={`return-decision-${decision}`}>
      <RhfTextField
        control={control}
        name="note"
        label={t(reject ? 'partners.returns.rejectNoteLabel' : 'partners.returns.approveNoteLabel')}
        hint={t(reject ? 'partners.returns.rejectNoteHint' : 'partners.returns.approveNoteHint')}
        required={reject}
        multiline
        minRows={3}
        slotProps={{ htmlInput: { maxLength: DECISION_NOTE_MAX } }}
      />
      <Stack direction="row" sx={{ gap: 1.5 }}>
        <DuncitButton variant="outlined" fullWidth disabled={busy} onClick={onCancel} data-testid="return-decision-cancel">
          {t('shell.common.cancel')}
        </DuncitButton>
        <DuncitButton type="submit" variant="contained" color={reject ? 'error' : 'primary'} fullWidth loading={busy} data-testid="return-decision-submit">
          {t(reject ? 'partners.returns.reject' : 'partners.returns.approve')}
        </DuncitButton>
      </Stack>
    </Stack>
  );
}
