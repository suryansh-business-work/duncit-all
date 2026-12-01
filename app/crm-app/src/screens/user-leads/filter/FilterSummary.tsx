import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, useTheme } from 'tamagui';
import type { WaLeadFilter } from '@duncit/utils';

import { DuncitButton } from '@/components/DuncitButton';
import { MOBILE, RADII } from '@/constants/design';
import { groupText, ruleText } from '@/features/wa-leads/ruleText';
import type { LeadFacets } from '@/features/wa-leads/types';
import { useTranslation } from '@/hooks/useTranslation';

interface Props {
  filter: WaLeadFilter | null;
  /** The open list's name, or nothing. */
  listName: string;
  facets: LeadFacets | null;
  onChange: (filter: WaLeadFilter | null) => void;
  onCloseList: () => void;
  onClear: () => void;
}

function SummaryChip({
  label,
  onRemove,
  testID,
}: Readonly<{ label: string; onRemove: () => void; testID: string }>) {
  const { t } = useTranslation();
  const theme = useTheme();
  return (
    <XStack
      role="button"
      aria-label={t('crmApp.wa.removeValue', { vars: { value: label } })}
      onPress={onRemove}
      alignItems="center"
      gap="$1"
      minHeight={36}
      paddingHorizontal="$3"
      paddingVertical="$1"
      borderWidth={1}
      borderColor="$borderColor"
      borderRadius={RADII.lg}
      flexShrink={1}
      testID={testID}
    >
      <Text flexShrink={1} fontSize="$2">
        {label}
      </Text>
      <MaterialIcons name="close" size={MOBILE.iconSm} color={theme.muted?.val} />
    </XStack>
  );
}

/** Each rule and each group of the filter, every one removable. */
function FilterChips({
  filter,
  facets,
  onChange,
}: Readonly<{ filter: WaLeadFilter } & Pick<Props, 'facets' | 'onChange'>>) {
  const { t } = useTranslation();
  const { rules, groups } = filter;
  const joiner = filter.match === 'ANY' ? t('crmWaLeads.filter.any') : t('crmWaLeads.filter.all');
  return (
    <>
      {rules.length + groups.length > 1 ? (
        <Text color="$muted" fontSize="$2">
          {joiner}
        </Text>
      ) : null}
      {rules.map((rule, index) => (
        <SummaryChip
          key={JSON.stringify(rule)}
          label={ruleText(rule, t, facets)}
          onRemove={() => onChange({ ...filter, rules: rules.filter((item) => item !== rule) })}
          testID={`wa-summary-rule-${index}`}
        />
      ))}
      {groups.map((group, index) => (
        <SummaryChip
          key={JSON.stringify(group)}
          label={groupText(group, t, facets)}
          onRemove={() => onChange({ ...filter, groups: groups.filter((item) => item !== group) })}
          testID={`wa-summary-group-${index}`}
        />
      ))}
    </>
  );
}

/** What the list is limited to, in words: the open list, each rule and each group, every one removable. */
export function FilterSummary({
  filter,
  listName,
  facets,
  onChange,
  onCloseList,
  onClear,
}: Readonly<Props>) {
  const { t } = useTranslation();
  if (!filter && !listName) return null;
  return (
    <XStack gap="$2" flexWrap="wrap" alignItems="center" testID="wa-filter-summary">
      {listName ? (
        <SummaryChip
          label={t('crmWaLeads.filter.inList', { vars: { name: listName } })}
          onRemove={onCloseList}
          testID="wa-summary-list"
        />
      ) : null}
      {filter ? <FilterChips filter={filter} facets={facets} onChange={onChange} /> : null}
      <DuncitButton
        label={t('crmWaLeads.filter.clear')}
        onPress={onClear}
        variant="ghost"
        size="sm"
        testID="wa-summary-clear"
      />
    </XStack>
  );
}
