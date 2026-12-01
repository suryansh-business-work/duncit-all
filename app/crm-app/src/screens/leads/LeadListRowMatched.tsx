import { Text } from 'tamagui';

import type { LeadFact } from '@/features/leads-list/cardFacts';
import { platformNames } from '@/features/leads-list/listColumns';
import { displayDateTime } from '@/features/reminders/reminderTime';
import { useTranslation } from '@/hooks/useTranslation';

interface Props {
  matched: { platforms_used: string[]; last_activity_at?: string | null } | null;
  facts: ReadonlySet<LeadFact>;
}

/**
 * Devices and Last activity of the Duncit account a lead's contact belongs to,
 * the portal's two matched-user columns; "Not on Duncit" when there is none.
 */
export function LeadListRowMatched({ matched, facts }: Readonly<Props>) {
  const { t } = useTranslation();
  if (!matched) {
    return facts.has('devices') ? (
      <Text color="$muted" fontSize="$2">
        {t('crm.matchedUser.notOnDuncit')}
      </Text>
    ) : null;
  }
  const devices = platformNames(matched.platforms_used, t) || t('crmApp.common.dash');
  const activity = displayDateTime(matched.last_activity_at) || t('crm.matchedUser.noActivity');
  const line = [
    facts.has('devices') ? `${t('crm.matchedUser.devices')}: ${devices}` : '',
    facts.has('lastActivity') ? `${t('crm.matchedUser.lastActivity')}: ${activity}` : '',
  ].filter(Boolean);
  if (line.length === 0) return null;
  return (
    <Text color="$muted" fontSize="$2">
      {line.join(' · ')}
    </Text>
  );
}
