import type { Control } from 'react-hook-form';
import type { ConnectionFormValues, IntegrationFieldDef } from '@duncit/forms/schemas';
import RhfTextField from '../../forms/components/RhfTextField';
import { useTranslation } from '../../i18n/useTranslation';

interface Props {
  control: Control<ConnectionFormValues>;
  field: IntegrationFieldDef;
  /** A secret is already saved: a blank field keeps it. */
  secretOnFile: boolean;
  disabled?: boolean;
}

/** One provider credential; passwords masked. Native twin: CredentialField. */
export default function CredentialField({ control, field, secretOnFile, disabled = false }: Readonly<Props>) {
  const { t } = useTranslation();
  const masked = field.type === 'password';
  return (
    <RhfTextField
      control={control}
      name={field.name}
      label={field.label}
      required={field.required}
      disabled={disabled}
      type={field.type ?? 'text'}
      autoComplete={masked ? 'new-password' : 'off'}
      size="small"
      hint={field.secret && secretOnFile ? t('partners.brandWizard.integration.secretKept') : field.hint}
    />
  );
}
