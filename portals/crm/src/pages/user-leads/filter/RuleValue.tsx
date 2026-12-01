import { useState } from 'react';
import { Autocomplete, Chip, MenuItem, TextField } from '@mui/material';
import { DatePicker } from '@mui/x-date-pickers/DatePicker';
import { endOfDay, isValid, startOfDay } from 'date-fns';
import { useTranslation } from '@duncit/shell';
import { waFilterField, waFilterOp, type WaFilterField, type WaFilterRule } from '@duncit/utils';
import type { LeadFacets } from '../waLeads.gql';

interface Props<R extends WaFilterRule> {
  rule: R;
  facets: LeadFacets | null;
  onChange: (rule: R) => void;
}

interface Choice {
  value: string;
  label: string;
}

/** A picked day as the moment a rule compares with: its first one for "from", its last one for "until". */
const dayEdge = (date: Date | null, edge: 'start' | 'end'): string => {
  if (!date || !isValid(date)) return '';
  return (edge === 'start' ? startOfDay(date) : endOfDay(date)).toISOString();
};

/** What the picker of a field offers: its fixed codes, or the values the leads hold with how many. */
function useChoices(field: WaFilterField, facets: LeadFacets | null): Choice[] {
  const { t } = useTranslation();
  if (field.options) return field.options.map((option) => ({ value: option.value, label: t(option.labelKey) }));
  const values = field.facet ? (facets?.[field.facet] ?? []) : [];
  return values.map((item) => ({
    value: item.value,
    label: t('crmWaLeads.filter.valueCount', { vars: { label: item.label, count: item.count } }),
  }));
}

/** Text fields take any text beside the known values; codes and group ids do not. */
const takesAnyText = (field: WaFilterField): boolean => !field.options && field.key !== 'source_group_jids';

function ManyValues<R extends WaFilterRule>({ rule, facets, onChange, field }: Readonly<Props<R> & { field: WaFilterField }>) {
  const { t } = useTranslation();
  const choices = useChoices(field, facets);
  const [typed, setTyped] = useState('');
  const labelOf = (value: string) => choices.find((choice) => choice.value === value)?.label ?? value;
  const free = takesAnyText(field);
  const setValues = (values: readonly string[]) =>
    onChange({ ...rule, value: null, values: [...new Set(values.map((value) => value.trim()).filter(Boolean))] });

  // Text left in the box counts: a rule should not lose its value for not pressing Enter.
  const leave = () => {
    if (free && typed.trim()) setValues([...(rule.values ?? []), typed]);
    setTyped('');
  };

  return (
    <Autocomplete
      multiple
      fullWidth
      size="small"
      disableCloseOnSelect
      freeSolo={free}
      options={choices.map((choice) => choice.value)}
      getOptionLabel={labelOf}
      value={rule.values ?? []}
      inputValue={typed}
      onInputChange={(_, next) => setTyped(next)}
      onChange={(_, values) => setValues(values)}
      onBlur={leave}
      renderValue={(values, getItemProps) =>
        values.map((value, index) => {
          const { key, ...itemProps } = getItemProps({ index });
          return <Chip key={key} {...itemProps} size="small" label={labelOf(value)} />;
        })
      }
      renderInput={(params) => (
        <TextField
          {...params}
          label={t('crmWaLeads.filter.values')}
          placeholder={free ? t('crmWaLeads.filter.valuesPlaceholder') : undefined}
        />
      )}
    />
  );
}

interface SingleProps {
  field: WaFilterField;
  label: string;
  value: string;
  /** Which end of the day a date stands for. */
  edge: 'start' | 'end';
  onChange: (value: string) => void;
}

function SingleValue({ field, label, value, edge, onChange }: Readonly<SingleProps>) {
  const { t } = useTranslation();
  if (field.kind === 'date') {
    return (
      <DatePicker
        label={label}
        value={value ? new Date(value) : null}
        onChange={(date: Date | null) => onChange(dayEdge(date, edge))}
        slotProps={{ textField: { size: 'small', fullWidth: true } }}
      />
    );
  }
  if (field.options) {
    return (
      <TextField select size="small" fullWidth label={label} value={value} onChange={(e) => onChange(e.target.value)}>
        {field.options.map((option) => (
          <MenuItem key={option.value} value={option.value}>
            {t(option.labelKey)}
          </MenuItem>
        ))}
      </TextField>
    );
  }
  return (
    <TextField
      size="small"
      fullWidth
      type={field.kind === 'number' ? 'number' : 'text'}
      label={label}
      value={value}
      onChange={(e) => onChange(e.target.value)}
    />
  );
}

/** The editor a rule's operator needs: nothing, one value, several, two, or a number of days. */
export default function RuleValue<R extends WaFilterRule>({ rule, facets, onChange }: Readonly<Props<R>>) {
  const { t } = useTranslation();
  const field = waFilterField(rule.field);
  const input = field ? waFilterOp(field.kind, rule.op)?.input : undefined;
  if (!field || !input || input === 'none') return null;
  if (input === 'many') return <ManyValues rule={rule} facets={facets} onChange={onChange} field={field} />;
  if (input === 'days') {
    return (
      <TextField
        size="small"
        fullWidth
        type="number"
        label={t('crmWaLeads.filter.days')}
        value={rule.value ?? ''}
        onChange={(e) => onChange({ ...rule, value: e.target.value, values: null })}
        slotProps={{ htmlInput: { min: 1, step: 1 } }}
      />
    );
  }
  if (input === 'range') {
    const [from = '', to = ''] = rule.values ?? [];
    return (
      <>
        <SingleValue field={field} label={t('crmWaLeads.filter.from')} value={from} edge="start" onChange={(next) => onChange({ ...rule, value: null, values: [next, to] })} />
        <SingleValue field={field} label={t('crmWaLeads.filter.to')} value={to} edge="end" onChange={(next) => onChange({ ...rule, value: null, values: [from, next] })} />
      </>
    );
  }
  return (
    <SingleValue
      field={field}
      label={t('crmWaLeads.filter.value')}
      value={rule.value ?? ''}
      edge={rule.op === 'lte' ? 'end' : 'start'}
      onChange={(next) => onChange({ ...rule, value: next, values: null })}
    />
  );
}
