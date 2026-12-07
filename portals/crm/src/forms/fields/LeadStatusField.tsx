import { useFormContext } from 'react-hook-form';
import { useTranslation } from '@duncit/shell';
import { crmEarlierStatuses } from '@duncit/utils';
import SelectField from './SelectField';

/**
 * A lead form's Lead status, offered as its type's stages in funnel order. A
 * lead only moves forward, so every stage before the one it is saved in shows
 * greyed out (the server refuses those too). The Duncit CRM app's editor does
 * the same.
 */
export default function LeadStatusField({ options }: Readonly<{ options: string[] }>) {
  const { t } = useTranslation();
  const saved = useFormContext<{ lead_status?: string }>().formState.defaultValues?.lead_status;
  return (
    <SelectField
      name="lead_status"
      label={t('crm.forms.leadStatus')}
      options={options}
      disabledOptions={crmEarlierStatuses(options, saved)}
      required
      allowEmpty={false}
    />
  );
}
