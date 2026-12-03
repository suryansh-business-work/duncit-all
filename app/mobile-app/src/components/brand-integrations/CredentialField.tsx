import type { Control } from 'react-hook-form';
import type { ConnectionFormValues, IntegrationFieldDef } from '@duncit/forms/schemas';

import { FormTextField } from '@/components/FormTextField';
import { useTranslation } from '@/hooks/useTranslation';

interface Props {
  control: Control<ConnectionFormValues>;
  field: IntegrationFieldDef;
  /** This field's secret is already saved, so it may be left blank. */
  secretOnFile: boolean;
  /** Kept and shown, but not in use — the production user while sandbox mode is on. */
  disabled?: boolean;
}

/**
 * One credential input of a saved connection. A password or key is masked,
 * with the field's own eye toggle to check what was typed. A saved secret is
 * never shown back: the hint says it is kept while the box stays blank. RN twin
 * of the Partner app's CredentialField.
 */
export function CredentialField({
  control,
  field,
  secretOnFile,
  disabled = false,
}: Readonly<Props>) {
  const { t } = useTranslation();
  const masked = field.type === 'password';
  return (
    <FormTextField
      control={control}
      name={field.name}
      label={field.label}
      required={field.required}
      editable={!disabled}
      secureTextEntry={masked}
      keyboardType={field.type === 'email' ? 'email-address' : 'default'}
      autoCapitalize="none"
      autoComplete={masked ? 'new-password' : 'off'}
      hint={
        field.secret && secretOnFile ? t('partners.brandWizard.integration.secretKept') : field.hint
      }
    />
  );
}
