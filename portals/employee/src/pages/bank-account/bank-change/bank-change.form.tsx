import { useMemo, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Alert, Box, Stack } from '@mui/material';
import SendIcon from '@mui/icons-material/Send';
import { DuncitButton } from '@duncit/buttons';
import { RhfTextField } from '@duncit/forms';
import { bankChangeDefaults, makeBankChangeSchema, toBankChangeInput } from '@duncit/forms/schemas';
import { SingleImageUploadField } from '@duncit/media-picker';
import { useTranslation } from '@duncit/app-settings';
import { HR_BANK_CHANGE_LIMITS as L, HR_BANK_PROOF_FOLDER } from '@duncit/utils';
import type { BankChangeFormOutput, BankChangeFormProps, BankChangeFormValues } from './bank-change.types';

const grid = { display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' } };
const numeric = (testId: string) => ({ htmlInput: { inputMode: 'numeric' as const, autoComplete: 'off', 'data-testid': testId } });

/**
 * Ask HR to pay the salary into another account — the same rules as the
 * server (`makeBankChangeSchema`): the number typed twice, a valid IFSC and a
 * proof of the account. Nothing changes until HR approves. One
 * client_request_id per opening, so a double press sends one request.
 */
export default function BankChangeForm({ onCancel, onSubmit }: Readonly<BankChangeFormProps>) {
  const { t } = useTranslation();
  const schema = useMemo(() => makeBankChangeSchema(t), [t]);
  const [requestId] = useState(() => crypto.randomUUID());
  const {
    control,
    handleSubmit,
    formState: { isSubmitting },
  } = useForm<BankChangeFormValues, unknown, BankChangeFormValues>({ resolver: zodResolver(schema), defaultValues: bankChangeDefaults });
  const input = (testId: string, maxLength?: number) => ({ htmlInput: { maxLength, autoComplete: 'off', 'data-testid': testId } });

  return (
    <Stack
      component="form"
      noValidate
      spacing={2}
      sx={{ pt: 1 }}
      onSubmit={handleSubmit(async (values) => {
        const output: BankChangeFormOutput = toBankChangeInput(values, requestId);
        await onSubmit(output);
      })}
      data-testid="bank-change-form"
    >
      <Alert severity="info">{t('employeeSelf.bank.changeHint')}</Alert>
      <RhfTextField control={control} name="account_holder_name" label={t('employeeSelf.bank.form.holder')} required slotProps={input('bank-change-holder', L.holderMax)} />
      <Box sx={grid}>
        <RhfTextField control={control} name="account_number" label={t('employeeSelf.bank.form.number')} required slotProps={numeric('bank-change-number')} />
        <RhfTextField
          control={control}
          name="account_number_confirm"
          label={t('employeeSelf.bank.form.confirm')}
          required
          slotProps={numeric('bank-change-confirm')}
        />
        <RhfTextField control={control} name="ifsc" label={t('employeeSelf.bank.form.ifsc')} required slotProps={input('bank-change-ifsc')} />
        <RhfTextField control={control} name="bank_name" label={t('employeeSelf.bank.form.bankName')} slotProps={input('bank-change-bank', L.bankNameMax)} />
      </Box>
      <Controller
        control={control}
        name="proof_url"
        render={({ field, fieldState }) => (
          <SingleImageUploadField
            variant="url-button"
            label={t('employeeSelf.bank.form.proof')}
            helperText={fieldState.error?.message ?? t('employeeSelf.bank.form.proofHint')}
            error={!!fieldState.error}
            value={field.value}
            onChange={field.onChange}
            folder={HR_BANK_PROOF_FOLDER}
            accept="image/*,.pdf"
            maxBytes={null}
            buttonLabel={t('employeeSelf.bank.form.upload')}
          />
        )}
      />
      <RhfTextField control={control} name="note" label={t('employeeSelf.bank.form.note')} multiline minRows={2} slotProps={input('bank-change-note', L.noteMax)} />
      <Stack direction="row" spacing={1} sx={{ justifyContent: 'flex-end' }}>
        <DuncitButton onClick={onCancel} disabled={isSubmitting} data-testid="bank-change-cancel">
          {t('shell.common.cancel')}
        </DuncitButton>
        <DuncitButton type="submit" variant="contained" startIcon={<SendIcon />} loading={isSubmitting} data-testid="bank-change-submit">
          {t('employeeSelf.bank.form.submit')}
        </DuncitButton>
      </Stack>
    </Stack>
  );
}
