import { TextField } from '@mui/material';
import { useFormContext, useWatch } from 'react-hook-form';
import { RhfSwitch } from '@duncit/forms';
import HostDocumentField from './HostDocumentField';
import { useHostFieldProps } from './useHostFieldProps';
import type { HostCreateValues, HostEditValues } from '../../forms/host.form';
import { useTranslation } from '@duncit/app-settings';

type Values = HostCreateValues & Partial<HostEditValues>;

export default function HostVerificationSection() {
  const { t } = useTranslation();
  const { control, setValue } = useFormContext<Values>();
  const { tfProps } = useHostFieldProps();
  const policeOn = useWatch({ control, name: 'step3.police_verification_required' }) ?? true;
  const tags = useWatch({ control, name: 'step3.tags' });

  const opts = { shouldValidate: true, shouldDirty: true } as const;

  return (
    <>
      <RhfSwitch
        control={control}
        name="step3.police_verification_required"
        label={t('onboarding.hostForm.collectPoliceVerification')} hint={t('onboarding.hostForm.collectPoliceVerificationHint')}
      />
      {policeOn && (
        <HostDocumentField name="step3.police_verification_url" label={t('onboarding.hostForm.policeVerificationDocument')} />
      )}
      <TextField label={t('onboarding.hostForm.fullAddress')} multiline minRows={2} required {...tfProps('step3.full_address')} />
      <TextField
        label={t('onboarding.common.tags')}
        value={(tags ?? []).join(', ')}
        onChange={(event) =>
          setValue(
            'step3.tags',
            event.target.value.split(',').map((tag) => tag.trim()).filter(Boolean),
            opts,
          )
        }
        helperText={t('onboarding.hostForm.commaSeparatedHostTags')}
        fullWidth
        size="small"
      />
    </>
  );
}
