import { Autocomplete, Stack, TextField } from '@mui/material';
import { DatePicker } from '@mui/x-date-pickers/DatePicker';
import { format, isValid, parseISO } from 'date-fns';
import { useTranslation } from '@duncit/app-settings';
import { optionLabel } from '../labels';
import type { CrmAudienceField } from '../types';

interface Props {
  field: CrmAudienceField;
  op: string;
  value: string;
  values: string[];
  error?: string;
  onValue: (value: string) => void;
  onValues: (values: string[]) => void;
}

const toDate = (day: string | undefined) => {
  const parsed = day ? parseISO(day) : null;
  return parsed && isValid(parsed) ? parsed : null;
};
const toDay = (date: Date | null) => (date && isValid(date) ? format(date, 'yyyy-MM-dd') : '');

/** One of a pair of values, kept in its place. */
const at = (values: string[], index: number, next: string): string[] => {
  const copy = [values[0] ?? '', values[1] ?? '', values[2] ?? ''].slice(0, Math.max(values.length, index + 1));
  copy[index] = next;
  return copy;
};

function Choices({ field, values, error, onValues }: Readonly<Props>) {
  const { t } = useTranslation();
  const label = (value: string) => optionLabel(t, field, field.options.find((option) => option.value === value) ?? { value, label: value });
  return (
    <Autocomplete
      multiple
      size="small"
      options={field.options.map((option) => option.value)}
      value={values}
      getOptionLabel={label}
      onChange={(_event, next) => onValues(next)}
      renderInput={(params) => <TextField {...params} label={t('marketing.crmAudience.values')} error={Boolean(error)} helperText={error} />}
      sx={{ minWidth: 260, flex: 1 }}
    />
  );
}

function Numbers({ values, error, onValues }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1}>
      <TextField size="small" type="number" label={t('marketing.crmAudience.from')} value={values[0] ?? ''} error={Boolean(error)} helperText={error} onChange={(e) => onValues(at(values, 0, e.target.value))} />
      <TextField size="small" type="number" label={t('marketing.crmAudience.to')} value={values[1] ?? ''} error={Boolean(error)} onChange={(e) => onValues(at(values, 1, e.target.value))} />
    </Stack>
  );
}

function Days({ values, error, onValues }: Readonly<Props>) {
  const { t } = useTranslation();
  const picker = (index: 0 | 1, label: string, helperText?: string) => (
    <DatePicker
      label={label}
      value={toDate(values[index])}
      onChange={(date) => onValues(at(values, index, toDay(date)))}
      slotProps={{ textField: { size: 'small', error: Boolean(error), helperText } }}
    />
  );
  return (
    <Stack direction="row" spacing={1}>
      {picker(0, t('marketing.crmAudience.from'), error)}
      {picker(1, t('marketing.crmAudience.to'))}
    </Stack>
  );
}

function Near({ field, values, error, onValues }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} sx={{ flex: 1 }}>
      <Autocomplete
        size="small"
        options={field.options.map((option) => option.value)}
        value={values[0] || null}
        onChange={(_event, city) => onValues(at(at(values, 2, values[2] ?? ''), 0, city ?? ''))}
        renderInput={(params) => <TextField {...params} label={t('marketing.crmAudience.city')} error={Boolean(error)} helperText={error} />}
        sx={{ minWidth: 180, flex: 1 }}
      />
      <TextField size="small" label={t('marketing.crmAudience.area')} value={values[1] ?? ''} onChange={(e) => onValues(at(at(values, 2, values[2] ?? ''), 1, e.target.value))} />
      <TextField size="small" type="number" label={t('marketing.crmAudience.radius')} value={values[2] ?? ''} error={Boolean(error)} onChange={(e) => onValues(at(values, 2, e.target.value))} />
    </Stack>
  );
}

const DAY_OPS = new Set(['last_days', 'not_last_days', 'next_days']);
const ONE_VALUE_OPS = new Set([...DAY_OPS, 'contains', 'not_contains', 'gte', 'lte']);

/** What a comparison is made against. Nothing at all for one that says it by itself. */
export default function RuleValue(props: Readonly<Props>) {
  const { t } = useTranslation();
  const { field, op, value, error, onValue } = props;
  if (op === 'in' || op === 'not_in') return <Choices {...props} />;
  if (op === 'near') return <Near {...props} />;
  if (op === 'between') return field.kind === 'NUMBER' ? <Numbers {...props} /> : <Days {...props} />;
  if (!ONE_VALUE_OPS.has(op)) return null;
  const text = op === 'contains' || op === 'not_contains';
  const label = DAY_OPS.has(op) ? t('marketing.crmAudience.days') : t('marketing.crmAudience.number');
  return (
    <TextField
      size="small"
      type={text ? 'text' : 'number'}
      label={text ? t('marketing.crmAudience.value') : label}
      value={value}
      error={Boolean(error)}
      helperText={error}
      onChange={(event) => onValue(event.target.value)}
      sx={{ minWidth: 160 }}
    />
  );
}
