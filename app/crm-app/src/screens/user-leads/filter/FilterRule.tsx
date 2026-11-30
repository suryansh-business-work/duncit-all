import { XStack, YStack } from 'tamagui';
import { newWaRule, WA_FILTER_FIELDS, waFilterField, waFilterOp, waFilterOps } from '@duncit/utils';

import { IconButton } from '@/components/mobile/IconButton';
import { OptionPicker } from '@/components/OptionPicker';
import { SURFACE } from '@/components/surface';
import type { DraftRule } from '@/features/wa-leads/filterDraft';
import type { LeadFacets } from '@/features/wa-leads/types';
import { useTranslation } from '@/hooks/useTranslation';
import { RuleValue } from './RuleValue';

interface Props {
  rule: DraftRule;
  facets: LeadFacets | null;
  onChange: (rule: DraftRule) => void;
  onRemove: () => void;
  testID: string;
}

/** One rule: the field, how it compares, and what with. */
export function FilterRule({ rule, facets, onChange, onRemove, testID }: Readonly<Props>) {
  const { t } = useTranslation();
  const field = waFilterField(rule.field) ?? WA_FILTER_FIELDS[0];
  if (!field) return null;
  const ops = waFilterOps(field.kind);
  const current = waFilterOp(field.kind, rule.op);
  // An operator only AI or an old saved filter uses is offered while the rule holds it.
  const shownOps = current && !ops.includes(current) ? [...ops, current] : ops;
  const name = t(field.labelKey);

  const changeOp = (op: string) => {
    const sameInput = waFilterOp(field.kind, op)?.input === current?.input;
    onChange(sameInput ? { ...rule, op } : { ...rule, op, value: null, values: null });
  };

  return (
    <XStack
      {...SURFACE}
      gap="$2"
      alignItems="flex-start"
      role="group"
      aria-label={t('crmWaLeads.filter.ruleLabel', { vars: { field: name } })}
      testID={testID}
    >
      <YStack flex={1} gap="$2">
        <OptionPicker
          label={t('crmWaLeads.filter.field')}
          value={field.key}
          options={WA_FILTER_FIELDS.map((f) => ({ value: f.key, label: t(f.labelKey) }))}
          onChange={(key) => onChange({ ...newWaRule(key), id: rule.id })}
          testID={`${testID}-field`}
        />
        <OptionPicker
          label={t('crmWaLeads.filter.condition')}
          value={rule.op}
          options={shownOps.map((item) => ({ value: item.op, label: t(item.labelKey) }))}
          onChange={changeOp}
          testID={`${testID}-op`}
        />
        <RuleValue rule={rule} facets={facets} onChange={onChange} />
      </YStack>
      <IconButton
        icon={{ name: 'delete' }}
        label={t('crmWaLeads.filter.removeRule', { vars: { field: name } })}
        onPress={onRemove}
        testID={`${testID}-remove`}
      />
    </XStack>
  );
}
