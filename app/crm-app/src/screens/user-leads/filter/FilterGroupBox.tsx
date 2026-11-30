import { Text, XStack } from 'tamagui';

import { Card } from '@/components/Card';
import { DuncitButton } from '@/components/DuncitButton';
import { SelectChip } from '@/components/mobile/SelectChip';
import {
  withChangedRule,
  withoutRule,
  withRule,
  type DraftGroup,
} from '@/features/wa-leads/filterDraft';
import type { LeadFacets } from '@/features/wa-leads/types';
import { useTranslation } from '@/hooks/useTranslation';
import { FilterRule } from './FilterRule';

interface Props {
  title: string;
  group: DraftGroup;
  facets: LeadFacets | null;
  canAddRule: boolean;
  onChange: (change: (group: DraftGroup) => DraftGroup) => void;
  /** Left out for the filter itself, which cannot be removed. */
  onRemove?: () => void;
  testID: string;
}

const MATCHES = [
  { key: 'ALL', labelKey: 'crmWaLeads.filter.all' },
  { key: 'ANY', labelKey: 'crmWaLeads.filter.any' },
] as const;

/** A set of rules that must all match, or of which any may. */
export function FilterGroupBox({
  title,
  group,
  facets,
  canAddRule,
  onChange,
  onRemove,
  testID,
}: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <Card title={title} testID={testID}>
      <XStack
        gap="$2"
        role="radiogroup"
        aria-label={t('crmWaLeads.filter.matchLabel', { vars: { title } })}
      >
        {MATCHES.map((match) => (
          <SelectChip
            key={match.key}
            label={t(match.labelKey)}
            selected={group.match === match.key}
            onPress={() => onChange((now) => ({ ...now, match: match.key }))}
            testID={`${testID}-${match.key}`}
          />
        ))}
      </XStack>
      {group.rules.length === 0 ? (
        <Text color="$muted">{t('crmWaLeads.filter.noRules')}</Text>
      ) : null}
      {group.rules.map((rule, index) => (
        <FilterRule
          key={rule.id}
          rule={rule}
          facets={facets}
          onChange={(next) => onChange((now) => withChangedRule(now, next))}
          onRemove={() => onChange((now) => withoutRule(now, rule.id))}
          testID={`${testID}-rule-${index}`}
        />
      ))}
      <XStack gap="$2" flexWrap="wrap">
        <DuncitButton
          label={t('crmWaLeads.filter.addRule')}
          onPress={() => onChange(withRule)}
          variant="outline"
          size="sm"
          disabled={!canAddRule}
          testID={`${testID}-add`}
        />
        {onRemove ? (
          <DuncitButton
            label={t('crmWaLeads.filter.removeGroup')}
            onPress={onRemove}
            variant="ghost"
            tone="danger"
            size="sm"
            testID={`${testID}-remove`}
          />
        ) : null}
      </XStack>
    </Card>
  );
}
