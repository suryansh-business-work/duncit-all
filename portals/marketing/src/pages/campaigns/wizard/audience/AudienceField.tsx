import { Autocomplete, TextField } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import { optionDetail, optionGroup, optionName, OptionLine } from './option-copy';
import type { AudienceOption } from './audience';

interface Props {
  options: AudienceOption[];
  value: AudienceOption | null;
  loading: boolean;
  error?: string;
  onChange: (option: AudienceOption | null) => void;
  /** Each time the list is opened: one saved in another tab is there. */
  onOpen: () => void;
}

/** The one audience a campaign goes to, grouped by what it is made of. */
export default function AudienceField({ options, value, loading, error, onChange, onOpen }: Readonly<Props>) {
  const { t } = useTranslation();
  const hint = value ? optionDetail(t, value) : t('marketing.campaigns.audience.hint');
  return (
    <Autocomplete
      options={options}
      value={value}
      loading={loading}
      onOpen={onOpen}
      onChange={(_event, option) => onChange(option)}
      groupBy={(option) => optionGroup(t, option)}
      getOptionKey={(option) => option.key}
      getOptionLabel={(option) => optionName(t, option)}
      isOptionEqualToValue={(option, picked) => option.key === picked.key}
      renderOption={(props, option) => <OptionLine {...props} key={option.key} t={t} option={option} />}
      loadingText={t('marketing.campaigns.audience.loading')}
      noOptionsText={t('marketing.campaigns.audience.noLists')}
      renderInput={(params) => (
        <TextField {...params} required label={t('marketing.common.audience')} error={Boolean(error)} helperText={error ?? (hint || ' ')} />
      )}
    />
  );
}
