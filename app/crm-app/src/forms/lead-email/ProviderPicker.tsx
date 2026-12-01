import type { Control } from 'react-hook-form';

import { ProviderField } from '@/components/ProviderField';
import type { LeadEmailValues } from './lead-email.types';

/** Which email provider sends it. */
export function ProviderPicker({ control }: Readonly<{ control: Control<LeadEmailValues> }>) {
  return <ProviderField control={control} name="provider_id" type="SMTP" testID="compose" />;
}
