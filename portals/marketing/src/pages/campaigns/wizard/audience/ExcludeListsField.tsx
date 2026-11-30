import { Autocomplete, TextField } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import { optionGroup, optionName, OptionLine } from './option-copy';
import { MAX_EXCLUDED, type AudienceOption } from './audience';

interface Props {
  options: AudienceOption[];
  value: AudienceOption[];
  onChange: (listIds: string[]) => void;
}

/** Lists whose people are left out, whoever else they are in. */
export default function ExcludeListsField({ options, value, onChange }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <Autocomplete
      multiple
      disableCloseOnSelect
      options={options}
      value={value}
      onChange={(_event, picked) => onChange(picked.map((option) => option.key))}
      groupBy={(option) => optionGroup(t, option)}
      getOptionKey={(option) => option.key}
      getOptionLabel={(option) => optionName(t, option)}
      getOptionDisabled={() => value.length >= MAX_EXCLUDED}
      isOptionEqualToValue={(option, picked) => option.key === picked.key}
      renderOption={(props, option) => <OptionLine {...props} key={option.key} t={t} option={option} />}
      noOptionsText={t('marketing.campaigns.audience.noLists')}
      renderInput={(params) => (
        <TextField {...params} label={t('marketing.campaigns.audience.exclude')} helperText={t('marketing.campaigns.audience.excludeHint')} />
      )}
    />
  );
}
