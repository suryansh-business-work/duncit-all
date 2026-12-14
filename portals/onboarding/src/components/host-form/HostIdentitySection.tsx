import { TextField } from '@mui/material';
import { useFormContext, useWatch } from 'react-hook-form';
import { RhfSwitch } from '@duncit/forms';
import HostDocumentField from './HostDocumentField';
import MediaPickerField from '../MediaPickerField';
import { useHostFieldProps } from './useHostFieldProps';
import type { HostCreateValues, HostEditValues } from '../../forms/host.form';
import { useTranslation } from '@duncit/app-settings';

type Values = HostCreateValues & Partial<HostEditValues>;

export default function HostIdentitySection() {
  const { t } = useTranslation();
  const { control, setValue } = useFormContext<Values>();
  const { hasError, errorMessage, tfProps } = useHostFieldProps();
  const passportPhotoUrl = useWatch({ control, name: 'step2.passport_photo_url' });
  const aadharOn = useWatch({ control, name: 'step2.aadhar_required' }) ?? true;
  const panOn = useWatch({ control, name: 'step2.pan_required' }) ?? true;

  return (
    <>
      <RhfSwitch control={control} name="step2.aadhar_required" label={t('onboarding.hostForm.collectAadhaar')} />
      {aadharOn && (
        <>
          <TextField label={t('onboarding.hostForm.aadharNumber')} required {...tfProps('step2.aadhar_number', '12-digit number')} />
          <HostDocumentField name="step2.aadhar_image_url" label={t('onboarding.hostForm.aadharImage')} />
        </>
      )}
      <RhfSwitch control={control} name="step2.pan_required" label={t('onboarding.hostForm.collectPan')} />
      {panOn && (
        <>
          <TextField label={t('onboarding.hostForm.panNumber')} required {...tfProps('step2.pan_number', 'Format ABCDE1234F')} />
          <HostDocumentField name="step2.pan_image_url" label={t('onboarding.hostForm.panImage')} />
        </>
      )}
      <MediaPickerField
        label={t('onboarding.common.passportPhoto')}
        value={passportPhotoUrl ?? ''}
        onChange={(url) => setValue('step2.passport_photo_url', url, { shouldValidate: true, shouldDirty: true })}
        helperText={hasError('step2.passport_photo_url') ? errorMessage('step2.passport_photo_url') : ' '}
        folder="/hosts/photo"
        required
      />
    </>
  );
}
