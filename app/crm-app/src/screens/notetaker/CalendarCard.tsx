import { Text, XStack, YStack } from 'tamagui';
import { fireAndForget, logs } from '@duncit/logs';

import { Card } from '@/components/Card';
import { DuncitButton } from '@/components/DuncitButton';
import { Toggle } from '@/components/Toggle';
import type { Availability } from '@/features/notetaker/types';
import { useCalendar } from '@/features/notetaker/useCalendar';
import { useTranslation } from '@/hooks/useTranslation';

const SCOPE = 'crm-app/NotetakerCalendar';

interface Props {
  availability: Availability;
  /** Read the availability and the meetings again. */
  onChanged: () => void;
}

/**
 * Google Calendar: connect it (the Google page opens in the browser), let the
 * bot join calendar meetings with a Meet link on its own, read it now, or
 * disconnect it — the portal's calendar card.
 */
export function CalendarCard({ availability, onChanged }: Readonly<Props>) {
  const { t } = useTranslation();
  const calendar = useCalendar({ onChanged, fallbackError: t('crmApp.common.saveFailed') });
  const run = (work: Promise<void>, step: string) => fireAndForget(work, logs.crmApp, SCOPE, step);
  const connected = availability.calendar_connected;

  return (
    <Card title={t('notetaker.calendar.title')} testID="notetaker-calendar">
      {connected ? (
        <>
          <Text color="$muted">
            {t('notetaker.calendar.connectedAs', {
              vars: { email: availability.calendar_email },
            })}
          </Text>
          <XStack alignItems="center" gap="$3">
            <YStack flex={1}>
              <Text>{t('notetaker.calendar.autoJoin')}</Text>
              <Text color="$muted" fontSize="$2">
                {t('notetaker.calendar.autoJoinHint')}
              </Text>
            </YStack>
            <Toggle
              checked={availability.calendar_auto_join}
              onChange={(enabled) => run(calendar.setAutoJoin(enabled), 'autoJoin')}
              disabled={calendar.busy === 'autoJoin'}
              label={t('notetaker.calendar.autoJoin')}
              testID="notetaker-calendar-auto-join"
            />
          </XStack>
          <XStack gap="$2">
            <DuncitButton
              label={t('notetaker.calendar.sync')}
              onPress={() => run(calendar.sync(), 'sync')}
              loading={calendar.busy === 'sync'}
              variant="outline"
              size="sm"
              testID="notetaker-calendar-sync"
            />
            <DuncitButton
              label={t('notetaker.calendar.disconnect')}
              onPress={() => run(calendar.disconnect(), 'disconnect')}
              loading={calendar.busy === 'disconnect'}
              variant="ghost"
              tone="danger"
              size="sm"
              testID="notetaker-calendar-disconnect"
            />
          </XStack>
        </>
      ) : (
        <>
          <Text color="$muted">{t('notetaker.calendar.notConnected')}</Text>
          <DuncitButton
            label={t('notetaker.calendar.connect')}
            onPress={() => run(calendar.connect(), 'connect')}
            loading={calendar.busy === 'connect'}
            variant="outline"
            testID="notetaker-calendar-connect"
          />
        </>
      )}
      {calendar.synced === null ? null : (
        <Text color="$success" role="status" aria-live="polite" testID="notetaker-calendar-synced">
          {t('notetaker.calendar.synced', { count: calendar.synced })}
        </Text>
      )}
      {calendar.error ? (
        <Text color="$danger" role="alert" testID="notetaker-calendar-error">
          {calendar.error}
        </Text>
      ) : null}
    </Card>
  );
}
