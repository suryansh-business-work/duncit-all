import { useState } from 'react';
import { useQuery } from '@apollo/client/react';
import { Autocomplete, TextField } from '@mui/material';
import { useTranslation } from '@duncit/shell';
import { useDebouncedValue } from '@duncit/ui';
import { CRM_MOVE_LEAD_TYPE_KEY, parseApiError } from '@duncit/utils';
import { PREVIEW_LEAD_SEARCH, type PreviewLead } from '../../../api/callWorkflow.gql';

interface Props {
  value: PreviewLead | null;
  onChange: (lead: PreviewLead | null) => void;
}

/** One lead of any type, found with the CRM's lead search (searchCrmLeads) as the name, city, phone or email is typed; a failed search says why in the list. */
export default function LeadPicker({ value, onChange }: Readonly<Props>) {
  const { t } = useTranslation();
  const [input, setInput] = useState('');
  const search = useDebouncedValue(input.trim(), 300);
  const { data, loading, error } = useQuery(PREVIEW_LEAD_SEARCH, {
    variables: { input: { search: search || undefined, page_size: 10, sort: 'NEWEST' } },
    fetchPolicy: 'cache-first',
  });
  const typeOf = (lead: PreviewLead) => t(CRM_MOVE_LEAD_TYPE_KEY[lead.entity_type]);

  return (
    <Autocomplete<PreviewLead>
      value={value}
      onChange={(_event, lead) => onChange(lead)}
      inputValue={input}
      onInputChange={(_event, next) => setInput(next)}
      options={data?.searchCrmLeads.rows ?? []}
      loading={loading}
      filterOptions={(options) => options}
      isOptionEqualToValue={(option, selected) => option.id === selected.id}
      getOptionLabel={(lead) => [lead.name, lead.city].filter(Boolean).join(' · ')}
      groupBy={typeOf}
      noOptionsText={error ? parseApiError(error) : t('crm.callWorkflow.preview.noLeads')}
      renderInput={(params) => (
        <TextField {...params} size="small" label={t('crm.callWorkflow.preview.lead')} helperText={t('crm.callWorkflow.preview.leadHint')} />
      )}
    />
  );
}
