import { useMemo, useState } from 'react';
import { YStack } from 'tamagui';
import { fireAndForget, logs } from '@duncit/logs';

import { StateView } from '@/components/StateView';
import { CrmAppRemindersDocument } from '@/graphql/reminders';
import type { LeadKind } from '@/features/leads/leadKinds';
import type { CalendarEvent } from '@/features/reminders/calendarView';
import { useGqlQuery } from '@/hooks/useGqlQuery';
import { useTranslation } from '@/hooks/useTranslation';
import { ReminderRow, type ReminderItem } from '@/screens/reminders/ReminderRow';
import { RemindersEventSheet } from '@/screens/reminders/RemindersEventSheet';

interface Props {
  kind: LeadKind;
  id: string;
  /** The lead whose page this is, named in a reminder's details. */
  lead: { name: string };
}

/** A reminder as the shared sheet shows it; without its lead's id, as that lead's page is already open. */
const eventOf = (reminder: ReminderItem, leadName: string): CalendarEvent<ReminderItem> => ({
  id: `r-${reminder.id}`,
  date: new Date(reminder.due_at),
  title: reminder.title,
  kind: 'reminder',
  status: reminder.status,
  entity: reminder.entity_type,
  leadId: null,
  leadName,
  notes: reminder.notes,
  reminder,
});

/**
 * This lead's reminders, done and pending — the portal's Reminders tab: tick
 * one done, or tap it for its details, to edit it or to delete it.
 */
export function LeadReminders({ kind, id, lead }: Readonly<Props>) {
  const { t } = useTranslation();
  const [selected, setSelected] = useState<ReminderItem | null>(null);
  const variables = useMemo(() => ({ filter: { entity_type: kind, lead_id: id } }), [kind, id]);
  const { data, loading, error, refetch } = useGqlQuery(CrmAppRemindersDocument, variables, {
    fallbackError: t('crmApp.common.loadFailed'),
  });
  const event = useMemo(
    () => (selected ? eventOf(selected, lead.name) : null),
    [selected, lead.name],
  );
  const reload = () => fireAndForget(refetch(), logs.crmApp, 'crm-app/LeadReminders', 'refetch');
  const close = () => setSelected(null);
  const rows = [...(data?.crmReminders ?? [])].sort((a, b) => a.due_at.localeCompare(b.due_at));
  return (
    <YStack>
      <StateView
        loading={loading && !data}
        error={error}
        empty={data && rows.length === 0 ? t('crmApp.reminder.empty') : null}
        onRetry={refetch}
      />
      {rows.map((r) => (
        <ReminderRow
          key={r.id}
          reminder={r}
          onChanged={reload}
          onOpen={() => setSelected(r)}
          onDetails={() => setSelected(r)}
          showNotes
        />
      ))}
      <RemindersEventSheet event={event} onClose={close} onChanged={reload} onOpenLead={close} />
    </YStack>
  );
}
