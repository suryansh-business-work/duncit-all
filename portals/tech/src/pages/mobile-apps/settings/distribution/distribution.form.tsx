import { useEffect, useMemo } from 'react';
import { useFieldArray, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { MenuItem, Stack, Typography } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import DeleteIcon from '@mui/icons-material/Delete';
import { DuncitButton, DuncitIconButton } from '@duncit/buttons';
import { RhfTextField } from '@duncit/forms';
import { useTranslation } from '@duncit/shell';
import type { AppBuildPlatform } from '../../../app-builds/queries';
import { SETUP_STATUS_KEY } from '../../labels';
import type { MobileDistribution } from '../../queries';
import { distributionSchema, SETUP_STATUSES, toFormValues, type DistributionValues } from './distribution.types';

interface Props {
  platform: AppBuildPlatform;
  stored: MobileDistribution;
  busy: boolean;
  onSubmit: (values: DistributionValues) => void;
}

const BLANK = { organization_id: '', name: '', description: '' };

/** A release waits for the first two steps; the last is only a record (server `setupGaps`). */
const REQUIRED = 'techMobile.setupRequiredHint';
const OPTIONAL = 'techMobile.setupOptionalHint';

/** What each step is called on each store, and the one the store itself calls by another name. */
const STATUS_FIELDS: Record<AppBuildPlatform, readonly { name: 'enrollment_status' | 'distribution_status' | 'management_status'; key: string; hint: string }[]> = {
  ANDROID: [
    { name: 'enrollment_status', key: 'techMobile.setupAndroidEnterprise', hint: REQUIRED },
    { name: 'distribution_status', key: 'techMobile.setupManagedPlay', hint: REQUIRED },
    { name: 'management_status', key: 'techMobile.setupManagedTesting', hint: OPTIONAL },
  ],
  IOS: [
    { name: 'enrollment_status', key: 'techMobile.setupAppleBusiness', hint: REQUIRED },
    { name: 'distribution_status', key: 'techMobile.setupCustomApp', hint: REQUIRED },
    { name: 'management_status', key: 'techMobile.setupMdm', hint: OPTIONAL },
  ],
};

/** The organizations that may have the application, and how far its private setup has got. */
export default function DistributionForm({ platform, stored, busy, onSubmit }: Readonly<Props>) {
  const { t } = useTranslation();
  const schema = useMemo(
    () =>
      distributionSchema(platform, {
        idFormat: t(platform === 'ANDROID' ? 'techMobile.idFormatGoogle' : 'techMobile.idFormatApple'),
        idTwice: t('techMobile.idTwice'),
        tooLong: t('techMobile.textTooLong'),
      }),
    [platform, t]
  );
  const { control, handleSubmit, reset, formState } = useForm<DistributionValues>({
    defaultValues: toFormValues(stored),
    resolver: zodResolver(schema),
    mode: 'onBlur',
  });
  const { fields, append, remove } = useFieldArray({ control, name: 'organizations' });

  // Server round-trips (load + save) re-arm the form with what is now stored.
  useEffect(() => {
    reset(toFormValues(stored));
  }, [stored, reset]);

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate data-testid={`distribution-form-${platform.toLowerCase()}`}>
      <Stack spacing={2}>
        <Typography variant="subtitle2" component="h3">
          {t('techMobile.allowedOrganizations')}
        </Typography>
        {fields.map((field, index) => (
          <Stack key={field.id} direction={{ xs: 'column', sm: 'row' }} spacing={1} sx={{ alignItems: { sm: 'flex-start' } }}>
            <RhfTextField
              control={control}
              name={`organizations.${index}.organization_id`}
              label={t('techMobile.organizationId')}
              hint={t(platform === 'ANDROID' ? 'techMobile.organizationIdHintGoogle' : 'techMobile.organizationIdHintApple')}
              required
            />
            <RhfTextField control={control} name={`organizations.${index}.name`} label={t('techMobile.organizationName')} hint={t('techMobile.organizationNameHint')} />
            <RhfTextField control={control} name={`organizations.${index}.description`} label={t('techMobile.organizationDescription')} hint={t('techMobile.organizationDescriptionHint')} />
            <DuncitIconButton aria-label={t('techMobile.removeOrganization', { vars: { number: String(index + 1) } })} onClick={() => remove(index)}>
              <DeleteIcon fontSize="small" />
            </DuncitIconButton>
          </Stack>
        ))}
        <Stack direction="row">
          <DuncitButton size="small" startIcon={<AddIcon />} onClick={() => append(BLANK)}>
            {t('techMobile.addOrganization')}
          </DuncitButton>
        </Stack>
        {STATUS_FIELDS[platform].map(({ name, key, hint }) => (
          <RhfTextField key={name} control={control} name={name} label={t(key)} hint={t(hint)} select>
            {SETUP_STATUSES.map((status) => (
              <MenuItem key={status} value={status}>
                {t(SETUP_STATUS_KEY[status])}
              </MenuItem>
            ))}
          </RhfTextField>
        ))}
        <Stack direction="row" useFlexGap sx={{ justifyContent: 'flex-end', alignItems: 'center', gap: 1.5 }}>
          {formState.isDirty && (
            <Typography variant="caption" role="status" sx={{ color: 'warning.main' }}>
              {t('techMobile.unsaved')}
            </Typography>
          )}
          <DuncitButton type="submit" variant="contained" loading={busy}>
            {t('techMobile.save')}
          </DuncitButton>
        </Stack>
      </Stack>
    </form>
  );
}
