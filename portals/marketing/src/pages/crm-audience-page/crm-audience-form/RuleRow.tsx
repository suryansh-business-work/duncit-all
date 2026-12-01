import { Autocomplete, MenuItem, Stack, TextField, Typography } from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';
import { DuncitIconButton } from '@duncit/buttons';
import { useController, useFormContext } from 'react-hook-form';
import { useTranslation } from '@duncit/app-settings';
import { fieldLabel } from '../field-labels';
import { groupLabel, leadTypeLabel, opLabel } from '../labels';
import type { CrmAudienceField, LeadType } from '../types';
import RuleValue from './RuleValue';
import type { CrmAudienceValues } from './crm-audience.types';

interface Props {
  group: number;
  rule: number;
  fields: readonly CrmAudienceField[];
  leadTypes: readonly LeadType[];
  onRemove: () => void;
}

/** The lead types a filter leaves alone, when the list draws from some it does not have. */
const narrowsOnlySome = (field: CrmAudienceField, leadTypes: readonly LeadType[]): boolean =>
  leadTypes.some((type) => !field.lead_types.includes(type));

/** The field with the values one of the picked lead types can have — all of them when none of those types has the field. */
function offeredTo(field: CrmAudienceField, leadTypes: readonly LeadType[]): CrmAudienceField {
  const options = field.options.filter((option) => option.lead_types?.some((type) => leadTypes.includes(type)) ?? true);
  return options.length > 0 ? { ...field, options } : field;
}

/** One filter: what is asked, how it is compared, and against what. */
export default function RuleRow({ group, rule, fields, leadTypes, onRemove }: Readonly<Props>) {
  const { t } = useTranslation();
  const { control } = useFormContext<CrmAudienceValues>();
  const { field, fieldState } = useController({ control, name: `groups.${group}.rules.${rule}` });
  const picked = fields.find((item) => item.key === field.value.field) ?? null;
  // A message about the whole filter sits on its value, whichever part is missing.
  const problem = (fieldState.error as { value?: { message?: string } } | undefined)?.value?.message;
  const change = (patch: Partial<typeof field.value>) => field.onChange({ ...field.value, ...patch });

  return (
    <Stack spacing={0.5}>
      <Stack direction={{ xs: 'column', md: 'row' }} spacing={1} sx={{ alignItems: { md: 'flex-start' } }}>
        <Autocomplete<CrmAudienceField>
          size="small"
          options={[...fields]}
          value={picked}
          groupBy={(item) => groupLabel(t, item.group)}
          getOptionLabel={(item) => fieldLabel(t, item)}
          isOptionEqualToValue={(a, b) => a.key === b.key}
          onBlur={field.onBlur}
          onChange={(_event, item) => field.onChange({ field: item?.key ?? '', op: item?.ops[0] ?? '', value: '', values: [] })}
          renderInput={(params) => (
            <TextField {...params} label={t('marketing.crmAudience.filter')} error={Boolean(problem) && !picked} helperText={picked ? undefined : problem} />
          )}
          sx={{ minWidth: 240, flex: 1 }}
        />
        {picked && (
          <TextField
            select
            size="small"
            label={t('marketing.crmAudience.comparison')}
            value={field.value.op}
            onChange={(event) => change({ op: event.target.value, value: '', values: [] })}
            sx={{ minWidth: 180 }}
          >
            {picked.ops.map((op) => (
              <MenuItem key={op} value={op}>
                {opLabel(t, op)}
              </MenuItem>
            ))}
          </TextField>
        )}
        {picked && (
          <RuleValue
            field={offeredTo(picked, leadTypes)}
            op={field.value.op}
            value={field.value.value}
            values={field.value.values}
            error={problem}
            onValue={(value) => change({ value })}
            onValues={(values) => change({ values })}
          />
        )}
        <DuncitIconButton aria-label={t('marketing.crmAudience.removeFilter', { vars: { number: rule + 1 } })} onClick={onRemove}>
          <CloseIcon fontSize="small" />
        </DuncitIconButton>
      </Stack>
      {picked && narrowsOnlySome(picked, leadTypes) && (
        <Typography variant="caption" sx={{ color: 'text.secondary' }}>
          {t('marketing.crmAudience.onlyFor', { vars: { types: picked.lead_types.map((type) => leadTypeLabel(t, type)).join(', ') } })}
        </Typography>
      )}
    </Stack>
  );
}
