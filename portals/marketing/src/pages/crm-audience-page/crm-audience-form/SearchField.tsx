import { InputAdornment, TextField } from '@mui/material';
import SearchIcon from '@mui/icons-material/Search';
import { useController, useFormContext } from 'react-hook-form';
import { useTranslation } from '@duncit/app-settings';
import type { CrmAudienceValues } from './crm-audience.types';

/** Free text a lead has to carry besides matching the filters. It is saved with the list. */
export default function SearchField() {
  const { t } = useTranslation();
  const { control } = useFormContext<CrmAudienceValues>();
  const { field, fieldState } = useController({ control, name: 'search' });
  return (
    <TextField
      size="small"
      label={t('marketing.crmAudience.search')}
      name={field.name}
      value={field.value}
      onChange={field.onChange}
      onBlur={field.onBlur}
      inputRef={field.ref}
      error={Boolean(fieldState.error)}
      helperText={fieldState.error?.message ?? t('marketing.crmAudience.searchHint')}
      slotProps={{
        input: {
          startAdornment: (
            <InputAdornment position="start">
              <SearchIcon fontSize="small" />
            </InputAdornment>
          ),
        },
      }}
      sx={{ maxWidth: 520 }}
    />
  );
}
