import { TextField } from '@mui/material';
import { useFormContext, useWatch } from 'react-hook-form';
import { RhfSwitch } from '@duncit/forms';
import HostDocumentField from './HostDocumentField';
import MediaPickerField from '../MediaPickerField';
import IdDocumentsFields, { AadhaarAlternativeWarning } from '../id-documents/IdDocumentsFields';
import type { IdDocumentProblem } from '../id-documents/idDocuments';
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
  const idDocuments = useWatch({ control, name: 'step2.id_documents' }) ?? [];

  // The schema's message is the problem code; anything else (no error yet) shows the hint.
  const idDocumentProblem = (index: number): IdDocumentProblem | null => {
    const name = `step2.id_documents.${index}.number`;
    const message = hasError(name) ? errorMessage(name) : undefined;
    return message === 'required' || message === 'invalid' ? message : null;
  };

  return (
    <>
      <RhfSwitch control={control} name="step2.aadhar_required" label={t('onboarding.hostForm.collectAadhaar')} hint={t('onboarding.hostForm.collectAadhaarHint')} />
      <AadhaarAlternativeWarning />
      {aadharOn && (
        <>
          <TextField label={t('onboarding.hostForm.aadharNumber')} required {...tfProps('step2.aadhar_number', '12-digit number')} />
          <HostDocumentField name="step2.aadhar_image_url" label={t('onboarding.hostForm.aadharImage')} />
        </>
      )}
      <RhfSwitch control={control} name="step2.pan_required" label={t('onboarding.hostForm.collectPan')} hint={t('onboarding.hostForm.collectPanHint')} />
      {panOn && (
        <>
          <TextField label={t('onboarding.hostForm.panNumber')} required {...tfProps('step2.pan_number', 'Format ABCDE1234F')} />
          <HostDocumentField name="step2.pan_image_url" label={t('onboarding.hostForm.panImage')} />
        </>
      )}
      <IdDocumentsFields
        value={idDocuments}
        onChange={(next) => setValue('step2.id_documents', next, { shouldValidate: true, shouldDirty: true, shouldTouch: true })}
        problemFor={(kind) => idDocumentProblem(idDocuments.findIndex((doc) => doc.kind === kind))}
        folder="/hosts/docs"
      />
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
