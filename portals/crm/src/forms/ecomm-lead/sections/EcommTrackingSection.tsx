import { Stack } from '@mui/material';
import { FormField } from '@duncit/forms';
import SelectField from '../../fields/SelectField';
import DateField from '../../fields/DateField';
import FieldGrid from '../../fields/FieldGrid';
import AssigneeField from '../../fields/AssigneeField';
import type { CrmOptionGroup, ProspectLeadEntity } from '../../../api/crm.types';
import { leadStatusesOf } from '../../../lib/leadKinds';
import { useTranslation } from '@duncit/shell';

interface Props {
  config: CrmOptionGroup;
  /** Whose stages the Lead status list offers: the section is shared by the ecomm, creator and community forms. */
  entity?: 'ECOMM_LEAD' | ProspectLeadEntity;
}

export default function EcommTrackingSection({ config, entity = 'ECOMM_LEAD' }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <Stack spacing={1.5}>
      <FieldGrid>
        <SelectField name="lead_source" label={t('crm.forms.leadSource')} options={config.lead_sources} />
        <AssigneeField />
      </FieldGrid>
      <FieldGrid cols={3}>
        <SelectField name="lead_status" label={t('crm.forms.leadStatus')} options={leadStatusesOf(config, entity)} required allowEmpty={false} />
        <SelectField name="priority" label={t('crm.common.priority')} options={config.priorities} required allowEmpty={false} />
        <DateField name="next_follow_up_date" label={t('crm.forms.nextFollowUpDate')} />
      </FieldGrid>
      <FormField name="notes" label={t('crm.forms.notesRemarks')} size="small" multiline minRows={2} />
    </Stack>
  );
}
