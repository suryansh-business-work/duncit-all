import { Input, Label, YStack } from 'tamagui';
import { endOfDay, startOfDay } from 'date-fns';
import { waFilterOp, type WaFilterField } from '@duncit/utils';

import { ChipsInput, type ChipsOption } from '@/components/ChipsInput';
import { DateField } from '@/components/DateField';
import { OptionPicker } from '@/components/OptionPicker';
import type { DraftRule } from '@/features/wa-leads/filterDraft';
import type { LeadFacets } from '@/features/wa-leads/types';
import { useTranslation } from '@/hooks/useTranslation';

interface Props {
  rule: DraftRule;
  field: WaFilterField;
  facets: LeadFacets | null;
  onChange: (rule: DraftRule) => void;
}

/** A picked day as the moment a rule compares with: its first one for "from", its last one for "until". */
export const dayEdge = (date: Date | null, edge: 'start' | 'end'): string => {
  if (!date) return '';
  return (edge === 'start' ? startOfDay(date) : endOfDay(date)).toISOString();
};

/** Text fields take any text beside the known values; codes and group ids do not. */
const takesAnyText = (field: WaFilterField): boolean =>
  !field.options && field.key !== 'source_group_jids';

/** What the picker of a field offers: its fixed codes, or the values the leads hold with how many. */
function useChoices(field: WaFilterField, facets: LeadFacets | null): ChipsOption[] {
  const { t } = useTranslation();
  if (field.options)
    return field.options.map((option) => ({ value: option.value, label: t(option.labelKey) }));
  const values = field.facet ? (facets?.[field.facet] ?? []) : [];
  return values.map((item) => ({
    value: item.value,
    label: t('crmWaLeads.filter.valueCount', { vars: { label: item.label, count: item.count } }),
  }));
}

function ManyValues({ rule, field, facets, onChange }: Readonly<Props>) {
  const { t } = useTranslation();
  const free = takesAnyText(field);
  return (
    <ChipsInput
      label={t('crmWaLeads.filter.values')}
      value={rule.values ?? []}
      onChange={(values) => onChange({ ...rule, value: null, values })}
      options={useChoices(field, facets)}
      free={free}
      placeholder={free ? t('crmWaLeads.filter.valuesPlaceholder') : undefined}
      testID="wa-rule-values"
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
  testID: string;
}

function SingleValue({ field, label, value, edge, onChange, testID }: Readonly<SingleProps>) {
  const { t } = useTranslation();
  if (field.kind === 'date')
    return (
      <DateField
        label={label}
        value={value ? new Date(value) : null}
        onChange={(date) => onChange(dayEdge(date, edge))}
        placeholder={t('crmApp.common.dash')}
        testID={testID}
      />
    );
  if (field.options)
    return (
      <OptionPicker
        label={label}
        value={value}
        options={field.options.map((o) => ({ value: o.value, label: t(o.labelKey) }))}
        onChange={onChange}
        testID={testID}
      />
    );
  return (
    <TextValue
      label={label}
      value={value}
      keyboard={field.kind === 'number' ? 'decimal-pad' : 'default'}
      onChange={onChange}
      testID={testID}
    />
  );
}

interface TextProps {
  label: string;
  value: string;
  /** Whole numbers, numbers with decimals (AI confidence is 0 to 1), or any text. */
  keyboard: 'number-pad' | 'decimal-pad' | 'default';
  onChange: (value: string) => void;
  testID: string;
}

function TextValue({ label, value, keyboard, onChange, testID }: Readonly<TextProps>) {
  // Some keyboards write a decimal with a comma; the server reads a point.
  const change = (text: string) =>
    onChange(keyboard === 'decimal-pad' ? text.replace(',', '.') : text);
  return (
    <YStack gap="$1">
      <Label fontWeight="600">{label}</Label>
      <Input
        value={value}
        onChangeText={change}
        keyboardType={keyboard}
        aria-label={label}
        borderColor="$inputBorder"
        testID={testID}
      />
    </YStack>
  );
}

/** The editor a rule's operator needs: nothing, one value, several, two, or a number of days. */
export function RuleValue({ rule, field, facets, onChange }: Readonly<Props>) {
  const { t } = useTranslation();
  const input = waFilterOp(field.kind, rule.op)?.input;
  if (!input || input === 'none') return null;
  if (input === 'many')
    return (
      <ManyValues key={field.key} rule={rule} field={field} facets={facets} onChange={onChange} />
    );
  if (input === 'days')
    return (
      <TextValue
        label={t('crmWaLeads.filter.days')}
        value={rule.value ?? ''}
        keyboard="number-pad"
        onChange={(value) => onChange({ ...rule, value, values: null })}
        testID="wa-rule-days"
      />
    );
  if (input === 'range') {
    const [from = '', to = ''] = rule.values ?? [];
    return (
      <>
        <SingleValue
          field={field}
          label={t('crmWaLeads.filter.from')}
          value={from}
          edge="start"
          onChange={(next) => onChange({ ...rule, value: null, values: [next, to] })}
          testID="wa-rule-from"
        />
        <SingleValue
          field={field}
          label={t('crmWaLeads.filter.to')}
          value={to}
          edge="end"
          onChange={(next) => onChange({ ...rule, value: null, values: [from, next] })}
          testID="wa-rule-to"
        />
      </>
    );
  }
  return (
    <SingleValue
      field={field}
      label={t('crmWaLeads.filter.value')}
      value={rule.value ?? ''}
      edge={rule.op === 'lte' ? 'end' : 'start'}
      onChange={(value) => onChange({ ...rule, value, values: null })}
      testID="wa-rule-value"
    />
  );
}
