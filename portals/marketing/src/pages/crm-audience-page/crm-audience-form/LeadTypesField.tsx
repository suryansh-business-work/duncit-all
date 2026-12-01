import { Chip, FormControl, FormHelperText, FormLabel, Stack } from '@mui/material';
import CheckIcon from '@mui/icons-material/Check';
import { useController, useFormContext } from 'react-hook-form';
import { useTranslation } from '@duncit/app-settings';
import { leadTypeLabel } from '../labels';
import { LEAD_TYPES, type LeadType } from '../types';
import type { CrmAudienceValues } from './crm-audience.types';

/** Which of the CRM's lead lists this audience draws from. */
export default function LeadTypesField() {
  const { t } = useTranslation();
  const { control } = useFormContext<CrmAudienceValues>();
  const { field, fieldState } = useController({ control, name: 'lead_types' });
  const toggle = (type: LeadType) => {
    const picked = field.value.includes(type) ? field.value.filter((item) => item !== type) : [...field.value, type];
    field.onChange(LEAD_TYPES.filter((item) => picked.includes(item)));
  };
  return (
    <FormControl error={Boolean(fieldState.error)} component="fieldset">
      <FormLabel component="legend">{t('marketing.audiences.leadTypes')}</FormLabel>
      <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 1, py: 1 }}>
        {LEAD_TYPES.map((type) => {
          const on = field.value.includes(type);
          return (
            <Chip
              key={type}
              label={leadTypeLabel(t, type)}
              color={on ? 'primary' : 'default'}
              variant={on ? 'filled' : 'outlined'}
              icon={on ? <CheckIcon /> : undefined}
              aria-pressed={on}
              onClick={() => toggle(type)}
              data-testid={`crm-lead-type-${type}`}
            />
          );
        })}
      </Stack>
      <FormHelperText>{fieldState.error?.message ?? t('marketing.crmAudience.leadTypesHint')}</FormHelperText>
    </FormControl>
  );
}
