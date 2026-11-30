import { Alert, Stack, Typography } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import { DuncitButton } from '@duncit/buttons';
import { FormProvider, useFieldArray, type UseFormReturn } from 'react-hook-form';
import { useTranslation } from '@duncit/app-settings';
import type { CrmAudienceField } from '../types';
import GroupCard from './GroupCard';
import LeadTypesField from './LeadTypesField';
import MatchSelect from './MatchSelect';
import SearchField from './SearchField';
import { MAX_GROUPS, emptyGroup, type CrmAudienceValues } from './crm-audience.types';

interface Props {
  form: UseFormReturn<CrmAudienceValues>;
  fields: readonly CrmAudienceField[];
}

/** Which leads: their types, a search, then groups of filters. The page owns the form, because its preview reads it too. */
export default function CrmAudienceForm({ form, fields }: Readonly<Props>) {
  const { t } = useTranslation();
  const groups = useFieldArray({ control: form.control, name: 'groups' });
  const leadTypes = form.watch('lead_types');

  return (
    <FormProvider {...form}>
      <Stack spacing={2}>
        <LeadTypesField />
        <SearchField />
        {groups.fields.length > 1 && <MatchSelect name="match" label={t('marketing.crmAudience.matchGroups')} />}
        {groups.fields.length === 0 && (
          <Typography variant="body2" sx={{ color: 'text.secondary' }}>
            {t('marketing.crmAudience.noFilters')}
          </Typography>
        )}
        {groups.fields.map((item, index) => (
          <GroupCard key={item.id} index={index} fields={fields} leadTypes={leadTypes} onRemove={() => groups.remove(index)} />
        ))}
        {form.formState.errors.groups?.root?.message && <Alert severity="error">{form.formState.errors.groups.root.message}</Alert>}
        <DuncitButton
          variant="outlined"
          startIcon={<AddIcon />}
          disabled={groups.fields.length >= MAX_GROUPS}
          onClick={() => groups.append(emptyGroup())}
          sx={{ alignSelf: 'flex-start' }}
        >
          {t('marketing.crmAudience.addGroup')}
        </DuncitButton>
      </Stack>
    </FormProvider>
  );
}
