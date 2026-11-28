import { useEffect, useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Box, MenuItem, Stack, Typography } from '@mui/material';
import SendIcon from '@mui/icons-material/Send';
import { DuncitButton } from '@duncit/buttons';
import { RhfSelect, RhfTextField } from '@duncit/forms';
import { leaveRequestDefaults, makeLeaveRequestSchema, toLeaveRequestInput } from '@duncit/forms/schemas';
import { useTranslation } from '@duncit/app-settings';
import { HR_HALF_DAYS, HR_HALF_DAY_KEYS, HR_LEAVE_LIMITS, dateOfDayKey } from '@duncit/utils';
import LeaveDateField from './LeaveDateField';
import LeavePreviewPanel from './LeavePreviewPanel';
import { useLeavePreview } from './useLeavePreview';
import type { ApplyLeaveFormProps, ApplyLeaveFormValues } from './apply-leave.types';

const grid = { display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' } };

/** A day `days` after `date` (before, when negative), at local midnight. */
const shiftDays = (date: Date, days: number) => new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);

/**
 * Ask for leave — the same rules as the HR console and the server
 * (`makeLeaveRequestSchema`). The half-day choice exists only for a one-day
 * request of a type that allows it, and the cost is shown live once the form
 * is valid. One client_request_id per opening, so a double press or a retry
 * after a dropped connection makes one request, not two.
 */
export default function ApplyLeaveForm({ types, backdateDays, onCancel, onSubmit }: Readonly<ApplyLeaveFormProps>) {
  const { t } = useTranslation();
  const schema = useMemo(() => makeLeaveRequestSchema(t), [t]);
  const [requestId] = useState(() => crypto.randomUUID());
  const {
    control,
    handleSubmit,
    setValue,
    watch,
    formState: { isSubmitting },
  } = useForm<ApplyLeaveFormValues, unknown, ApplyLeaveFormValues>({ resolver: zodResolver(schema), defaultValues: leaveRequestDefaults });

  const values = watch();
  const bounds = useMemo(() => {
    const today = shiftDays(new Date(), 0);
    return { min: shiftDays(today, -backdateDays), max: shiftDays(today, HR_LEAVE_LIMITS.aheadMax) };
  }, [backdateDays]);
  const type = types.find((option) => option.id === values.leave_type_id);
  const halfDayAllowed = Boolean(type?.allow_half_day) && values.start_date !== '' && values.start_date === values.end_date;
  const start = dateOfDayKey(values.start_date);
  const endMin = start && start > bounds.min ? start : bounds.min;
  const preview = useLeavePreview(schema, values, requestId);

  // A half day stops making sense once the dates or the type change under it.
  useEffect(() => {
    if (!halfDayAllowed && values.half_day) setValue('half_day', '');
  }, [halfDayAllowed, values.half_day, setValue]);

  return (
    <Stack
      component="form"
      noValidate
      spacing={2}
      sx={{ pt: 1 }}
      onSubmit={handleSubmit(async (valid) => {
        await onSubmit(toLeaveRequestInput(valid, requestId));
      })}
      data-testid="apply-leave-form"
    >
      <RhfSelect
        control={control}
        name="leave_type_id"
        label={t('employeeSelf.leave.form.type')}
        required
        options={types.map((option) => ({ value: option.id, label: option.name }))}
        hint={type && !type.paid ? t('employeeSelf.leave.form.unpaidHint') : undefined}
        slotProps={{ htmlInput: { 'data-testid': 'apply-leave-type' } }}
      />
      <Box sx={grid}>
        <LeaveDateField control={control} name="start_date" label={t('employeeSelf.leave.form.start')} minDate={bounds.min} maxDate={bounds.max} />
        <LeaveDateField control={control} name="end_date" label={t('employeeSelf.leave.form.end')} minDate={endMin} maxDate={bounds.max} />
      </Box>
      {halfDayAllowed && (
        <RhfTextField
          control={control}
          name="half_day"
          select
          label={t('employeeSelf.leave.form.halfDay')}
          slotProps={{ select: { displayEmpty: true }, inputLabel: { shrink: true }, htmlInput: { 'data-testid': 'apply-leave-half-day' } }}
        >
          <MenuItem value="">{t('employeeSelf.leave.form.wholeDay')}</MenuItem>
          {HR_HALF_DAYS.map((half) => (
            <MenuItem key={half} value={half}>
              {t(HR_HALF_DAY_KEYS[half])}
            </MenuItem>
          ))}
        </RhfTextField>
      )}
      <RhfTextField
        control={control}
        name="reason"
        label={t('employeeSelf.leave.form.reason')}
        multiline
        minRows={2}
        slotProps={{ htmlInput: { maxLength: HR_LEAVE_LIMITS.reasonMax, 'data-testid': 'apply-leave-reason' } }}
      />
      <LeavePreviewPanel state={preview} />
      <Typography variant="caption" sx={{ color: 'text.secondary' }}>
        {t('employeeSelf.leave.form.routedHint')}
      </Typography>
      <Stack direction="row" spacing={1} sx={{ justifyContent: 'flex-end' }}>
        <DuncitButton onClick={onCancel} disabled={isSubmitting} data-testid="apply-leave-cancel">
          {t('shell.common.cancel')}
        </DuncitButton>
        <DuncitButton type="submit" variant="contained" startIcon={<SendIcon />} loading={isSubmitting} data-testid="apply-leave-submit">
          {t('employeeSelf.leave.form.submit')}
        </DuncitButton>
      </Stack>
    </Stack>
  );
}
