import { Text, XStack, YStack } from 'tamagui';
import { CRM_GEO_PRECISION_KEY, crmFormatKm } from '@duncit/utils';

import type { LeadFact } from '@/features/leads-list/cardFacts';
import { displayDay } from '@/features/leads-list/listColumns';
import type { LeadListRow as Row } from '@/features/leads-list/listKinds';
import { useTranslation } from '@/hooks/useTranslation';
import { EmailStatusBadge } from '@/screens/lead/tabs/contacts/EmailStatusBadge';
import type { EmailStatuses } from '@/screens/lead/tabs/contacts/useEmailStatuses';

interface Props {
  row: Row;
  facts: ReadonlySet<LeadFact>;
}

/** How far the lead is from the search centre, and how it was placed on the map. */
export function LeadListRowDistance({ row, facts }: Readonly<Props>) {
  const { t } = useTranslation();
  if (typeof row.distance_km !== 'number' || !facts.has('distance')) return null;
  const precision = row.geo_precision ? CRM_GEO_PRECISION_KEY[row.geo_precision] : undefined;
  const distance = t('crm.nearby.distanceValue', { vars: { km: crmFormatKm(row.distance_km) } });
  return (
    <YStack>
      <Text fontSize="$2" fontWeight="600" testID={`lead-list-distance-${row.id}`}>
        {[distance, precision ? t(precision.short) : ''].filter(Boolean).join(' · ')}
      </Text>
      {precision ? (
        <Text color="$muted" fontSize="$1">
          {t(precision.long)}
        </Text>
      ) : null}
    </YStack>
  );
}

/** The card's plain facts, each on only when the person shows it: email with its badge, then the rest in two lines. */
export function LeadListRowFacts({
  row,
  facts,
  statuses,
}: Readonly<Props & { statuses: EmailStatuses }>) {
  const { t } = useTranslation();
  const email = facts.has('email') ? (row.contacts[0]?.email ?? '') : '';
  const fact = (key: LeadFact, text: string | null | undefined) => (facts.has(key) ? text : '');
  const labelled = (key: LeadFact, label: string, text: string | null | undefined) =>
    text ? fact(key, `${label}: ${text}`) : '';
  const details = [
    fact('extra', row.extra),
    fact('city', row.city),
    fact('superCategory', row.super_category?.name),
  ].filter(Boolean);
  const owner = [
    labelled('assignedTo', t('crm.forms.assignedTo'), row.assigned_to),
    labelled('followUp', t('crm.leadList.followUp'), displayDay(row.next_follow_up_date)),
    labelled('created', t('shell.common.created'), displayDay(row.created_at)),
  ].filter(Boolean);
  return (
    <>
      {email ? (
        <XStack alignItems="center" gap="$2" flexWrap="wrap">
          <Text color="$muted" fontSize="$2" numberOfLines={1} flexShrink={1}>
            {email}
          </Text>
          <EmailStatusBadge email={email} statuses={statuses} />
        </XStack>
      ) : null}
      {details.length > 0 ? (
        <Text color="$muted" fontSize="$2" numberOfLines={2}>
          {details.join(' · ')}
        </Text>
      ) : null}
      {owner.length > 0 ? (
        <Text color="$muted" fontSize="$2">
          {owner.join(' · ')}
        </Text>
      ) : null}
    </>
  );
}
