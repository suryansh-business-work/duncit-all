import { useEffect, useMemo } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Card, CardContent, FormControlLabel, Radio, RadioGroup, Stack, TextField, Typography } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/app-settings';
import { DAILY_CHECKS_RANGE } from '@duncit/verification';

import VendorChoice from './VendorChoice';
import {
  makeVerificationSettingsSchema,
  valuesFrom,
  type VerificationSettings,
  type VerificationSettingsValues,
} from './verification-settings.types';

interface Props {
  settings: VerificationSettings;
  saving: boolean;
  onSubmit: (values: VerificationSettingsValues) => void;
}

type CapField = 'kyc_vendor_daily_attempts' | 'bank_verification_daily_attempts';

const CAPS: ReadonlyArray<{ field: CapField; labelKey: string }> = [
  { field: 'kyc_vendor_daily_attempts', labelKey: 'onboarding.verificationPage.kycCap' },
  { field: 'bank_verification_daily_attempts', labelKey: 'onboarding.verificationPage.bankCap' },
];

/**
 * The KYC vendor (one radio, so only one can be on) and the two daily caps. A
 * vendor whose keys are missing cannot be picked; the server refuses it too.
 */
export default function VerificationSettingsForm({ settings, saving, onSubmit }: Readonly<Props>) {
  const { t } = useTranslation();
  const page = 'onboarding.verificationPage';
  const schema = useMemo(() => makeVerificationSettingsSchema(t), [t]);
  const defaultValues = useMemo(() => valuesFrom(settings), [settings]);
  const {
    control,
    handleSubmit,
    reset,
    formState: { isDirty },
  } = useForm<VerificationSettingsValues>({ resolver: zodResolver(schema), defaultValues });

  useEffect(() => {
    reset(defaultValues);
  }, [defaultValues, reset]);

  return (
    <Stack spacing={2.5} component="form" noValidate onSubmit={handleSubmit(onSubmit)} data-testid="verification-settings-form">
      <Card variant="outlined">
        <CardContent>
          <Typography variant="subtitle1" component="h2" id="kyc-vendor-label" sx={{ fontWeight: 700 }}>
            {t(`${page}.vendorTitle`)}
          </Typography>
          <Typography variant="body2" sx={{ color: 'text.secondary', mb: 1 }}>
            {t(`${page}.vendorHint`)}
          </Typography>
          <Controller
            name="kyc_vendor"
            control={control}
            render={({ field }) => (
              <RadioGroup {...field} aria-labelledby="kyc-vendor-label">
                <FormControlLabel
                  value="NONE"
                  control={<Radio />}
                  data-testid="kyc-vendor-NONE"
                  label={
                    <Stack sx={{ py: 0.75 }}>
                      <Typography sx={{ fontWeight: 700 }}>{t(`${page}.vendorNone`)}</Typography>
                      <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                        {t(`${page}.vendorNoneHint`)}
                      </Typography>
                    </Stack>
                  }
                />
                {settings.vendors.map((status) => (
                  <VendorChoice key={status.vendor} status={status} />
                ))}
              </RadioGroup>
            )}
          />
        </CardContent>
      </Card>
      <Card variant="outlined">
        <CardContent>
          <Typography variant="subtitle1" component="h2" sx={{ fontWeight: 700, mb: 1.5 }}>
            {t(`${page}.limitsTitle`)}
          </Typography>
          <Stack direction={{ xs: 'column', md: 'row' }} spacing={2}>
            {CAPS.map(({ field: name, labelKey }) => (
              <Controller
                key={name}
                name={name}
                control={control}
                render={({ field, fieldState }) => (
                  <TextField
                    {...field}
                    value={Number.isNaN(field.value) ? '' : field.value}
                    onChange={(e) => field.onChange(e.target.value === '' ? Number.NaN : Number(e.target.value))}
                    type="number"
                    size="small"
                    label={t(labelKey)}
                    error={Boolean(fieldState.error)}
                    helperText={fieldState.error?.message ?? t(`${page}.capHint`, { vars: DAILY_CHECKS_RANGE })}
                    slotProps={{ htmlInput: { min: DAILY_CHECKS_RANGE.min, max: DAILY_CHECKS_RANGE.max, step: 1, 'data-testid': `cap-${name}` } }}
                    sx={{ flex: 1 }}
                  />
                )}
              />
            ))}
          </Stack>
        </CardContent>
      </Card>
      <DuncitButton type="submit" variant="contained" disabled={saving || !isDirty} sx={{ alignSelf: 'flex-start' }} data-testid="verification-settings-save">
        {saving ? t('shell.common.saving') : t('shell.common.save')}
      </DuncitButton>
    </Stack>
  );
}
