import { useState } from 'react';
import { MaterialIcons } from '@expo/vector-icons';
import { useNavigation, type NavigationProp } from '@react-navigation/native';
import { Text, XStack, YStack, useTheme } from 'tamagui';
import { fireAndForget, logs } from '@duncit/logs';

import { CrmAppToggleReminderDocument } from '@/graphql/reminders';
import { trackTaskCompleted } from '@/features/analytics/crmEvents';
import { displayDateTime } from '@/features/reminders/reminderTime';
import { dueUrgency } from '@/features/reminders/urgency';
import { isLeadKind } from '@/features/leads/leadKinds';
import { gqlRequest } from '@/services/graphql.client';
import { useTranslation } from '@/hooks/useTranslation';
import type { AppStackParamList } from '@/navigation/types';

export interface ReminderItem {
  id: string;
  entity_type: string;
  lead_id?: string | null;
  title: string;
  due_at: string;
  notes?: string | null;
  status: string;
}

interface Props {
  reminder: ReminderItem;
  onChanged: () => void;
  /** Opens the reminder's details (edit, delete, done) — the calendar's drawer. */
  onDetails?: () => void;
  /** What a tap on the reminder does instead of opening its lead (that lead's page is already open). */
  onOpen?: () => void;
  /** Its notes under the due time (the portal's Reminders tab of a lead). */
  showNotes?: boolean;
}

/** The round tick: marks the reminder done, or pending again. */
function ReminderCheck({
  reminder,
  busy,
  onToggle,
}: Readonly<{ reminder: ReminderItem; busy: boolean; onToggle: () => void }>) {
  const { t } = useTranslation();
  const theme = useTheme();
  const done = reminder.status === 'DONE';
  const vars = { vars: { title: reminder.title } };
  return (
    <XStack
      role="checkbox"
      aria-checked={done}
      aria-label={
        done ? t('crmApp.reminder.markPending', vars) : t('crmApp.reminder.markDone', vars)
      }
      aria-busy={busy}
      onPress={busy ? undefined : onToggle}
      hitSlop={8}
      testID={`reminder-toggle-${reminder.id}`}
    >
      <MaterialIcons
        name={done ? 'check-circle' : 'radio-button-unchecked'}
        size={26}
        color={theme.accentText?.val}
      />
    </XStack>
  );
}

/** One reminder: tick it done (or not), open its lead or its details. */
export function ReminderRow({
  reminder,
  onChanged,
  onDetails,
  onOpen,
  showNotes = false,
}: Readonly<Props>) {
  const { t } = useTranslation();
  const theme = useTheme();
  const navigation = useNavigation<NavigationProp<AppStackParamList>>();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const done = reminder.status === 'DONE';
  const urgency = dueUrgency(new Date(reminder.due_at), done, t);

  const toggle = async () => {
    setBusy(true);
    setFailed(false);
    try {
      await gqlRequest(CrmAppToggleReminderDocument, { id: reminder.id });
      // Pending → done is a completed task; done → pending is not.
      if (!done) trackTaskCompleted(reminder.entity_type, reminder.lead_id ?? null);
      onChanged();
    } catch (error) {
      logs.crmApp.warn('crm-app/ReminderRow', 'toggle', { error });
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };

  const kind = reminder.entity_type;
  const leadId = reminder.lead_id;
  const openLead =
    isLeadKind(kind) && leadId
      ? () => navigation.navigate('LeadDetail', { kind, id: leadId })
      : undefined;
  let bodyRole: 'button' | 'link' | undefined;
  if (onOpen) bodyRole = 'button';
  else if (openLead) bodyRole = 'link';

  return (
    <XStack gap="$3" paddingVertical="$2" alignItems="center" testID={`reminder-${reminder.id}`}>
      <ReminderCheck
        reminder={reminder}
        busy={busy}
        onToggle={() => fireAndForget(toggle(), logs.crmApp, 'crm-app/ReminderRow', 'toggle')}
      />
      <YStack flex={1} onPress={onOpen ?? openLead} role={bodyRole}>
        <Text fontWeight="600" textDecorationLine={done ? 'line-through' : 'none'}>
          {reminder.title}
        </Text>
        <Text color={urgency.color} fontSize="$2">
          {`${urgency.label} · ${displayDateTime(reminder.due_at)}`}
        </Text>
        {showNotes && reminder.notes ? (
          <Text color="$muted" fontSize="$2" testID={`reminder-notes-${reminder.id}`}>
            {reminder.notes}
          </Text>
        ) : null}
        {failed ? (
          <Text color="$danger" fontSize="$2">
            {t('crmApp.common.saveFailed')}
          </Text>
        ) : null}
      </YStack>
      {onDetails ? (
        <XStack
          role="button"
          aria-label={t('crmApp.reminder.details', { vars: { title: reminder.title } })}
          onPress={onDetails}
          padding="$2"
          hitSlop={8}
          testID={`reminder-details-${reminder.id}`}
        >
          <MaterialIcons name="more-vert" size={22} color={theme.muted?.val} />
        </XStack>
      ) : null}
    </XStack>
  );
}
