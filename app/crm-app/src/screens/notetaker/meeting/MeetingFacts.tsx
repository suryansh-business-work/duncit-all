import type { ReactNode } from 'react';
import { useNavigation, type NavigationProp } from '@react-navigation/native';
import { Text, XStack, YStack } from 'tamagui';
import { formatDateTime } from '@duncit/datetime';
import { CRM_DASH } from '@duncit/utils';

import { Card } from '@/components/Card';
import { leadOfLink } from '@/features/notetaker/leadLink';
import { durationText } from '@/features/notetaker/meetingRules';
import type { MeetingDetail } from '@/features/notetaker/types';
import { languageOptions } from '@/forms/notetaker-schedule';
import { useTranslation } from '@/hooks/useTranslation';
import type { AppStackParamList } from '@/navigation/types';
import { MeetingStatusChip } from '../MeetingStatusChip';

const at = (iso: string | null | undefined) => (iso ? formatDateTime(new Date(iso)) : null);

function Fact({ label, children }: Readonly<{ label: string; children: ReactNode }>) {
  return (
    <XStack gap="$3" alignItems="flex-start">
      <Text width="40%" color="$muted">
        {label}
      </Text>
      <YStack flex={1}>{typeof children === 'string' ? <Text>{children}</Text> : children}</YStack>
    </XStack>
  );
}

/**
 * Where a meeting is and what happened: status, the bot's name, admission,
 * times, how long it recorded, the people in the call, who confirmed consent,
 * the lead it is about, and why it failed when it did.
 */
export function MeetingFacts({ meeting }: Readonly<{ meeting: MeetingDetail }>) {
  const { t } = useTranslation();
  const navigation = useNavigation<NavigationProp<AppStackParamList>>();
  const lead = leadOfLink(meeting.link);
  const language = languageOptions(t).find((option) => option.value === meeting.language);
  const duration = durationText(meeting.duration_seconds);
  const rows: [string, ReactNode][] = [
    [
      t('notetaker.col.status'),
      <MeetingStatusChip key="s" status={meeting.status} testID="meeting-status" />,
    ],
    [t('notetaker.detail.bot'), meeting.bot_name],
    [
      t('notetaker.detail.admission'),
      meeting.admitted_at
        ? t('notetaker.detail.admittedAt', {
            vars: { time: formatDateTime(new Date(meeting.admitted_at)) },
          })
        : t('notetaker.detail.notAdmitted'),
    ],
  ];
  const optional: [string, string | null][] = [
    [t('notetaker.detail.scheduledAt'), at(meeting.scheduled_at)],
    [t('notetaker.detail.startedAt'), at(meeting.started_at)],
    [t('notetaker.detail.endedAt'), at(meeting.ended_at)],
    [t('notetaker.detail.duration'), duration],
    [
      t('notetaker.detail.participants'),
      meeting.participants == null ? null : String(meeting.participants),
    ],
    [t('notetaker.detail.owner'), meeting.owner_name || null],
    [t('notetaker.detail.language'), language?.label ?? null],
  ];
  for (const [label, value] of optional) if (value) rows.push([label, value]);
  if (meeting.link) {
    rows.push([
      t('notetaker.detail.link'),
      lead ? (
        <Text
          role="link"
          color="$accentText"
          onPress={() => navigation.navigate('LeadDetail', lead)}
          testID="meeting-lead-link"
        >
          {meeting.link.label}
        </Text>
      ) : (
        meeting.link.label
      ),
    ]);
  }
  rows.push([
    t('notetaker.detail.consent'),
    meeting.consent_confirmed_by
      ? t('notetaker.detail.consentBy', {
          vars: {
            name: meeting.consent_confirmed_by,
            time: at(meeting.consent_confirmed_at) ?? '',
          },
        })
      : t('notetaker.detail.noConsent'),
  ]);
  return (
    <Card testID="meeting-facts">
      {rows.map(([label, value]) => (
        <Fact key={label} label={label}>
          {value}
        </Fact>
      ))}
      {meeting.status === 'PROCESSING' && meeting.segments_total > 0 ? (
        <Text color="$muted" testID="meeting-progress">
          {t('notetaker.detail.progress', {
            vars: { done: meeting.segments_done, total: meeting.segments_total },
          })}
        </Text>
      ) : null}
      {meeting.failure_reason ? (
        <Fact label={t('notetaker.detail.failure')}>
          <Text color="$danger">{meeting.failure_reason}</Text>
        </Fact>
      ) : null}
      {meeting.notes_error ? (
        <Fact label={t('notetaker.detail.notesError')}>
          <Text color="$danger">{meeting.notes_error}</Text>
        </Fact>
      ) : null}
      {meeting.reviewed_by ? (
        <Text color="$success" testID="meeting-reviewed">
          {t('notetaker.detail.reviewedBy', {
            vars: { name: meeting.reviewed_by, time: at(meeting.reviewed_at) ?? CRM_DASH },
          })}
          {meeting.crm_activity_id ? ` ${t('notetaker.detail.savedToCrm')}` : ''}
        </Text>
      ) : null}
    </Card>
  );
}
