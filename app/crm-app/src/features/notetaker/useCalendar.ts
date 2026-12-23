import { useState } from 'react';
import { Linking } from 'react-native';

import {
  CrmAppNotetakerAutoJoinDocument,
  CrmAppNotetakerConnectCalendarDocument,
  CrmAppNotetakerDisconnectCalendarDocument,
  CrmAppNotetakerSyncCalendarDocument,
} from '@/graphql/notetaker';
import { gqlRequest } from '@/services/graphql.client';
import { errorMessage } from '@/utils/errors';

type CalendarTask = 'connect' | 'disconnect' | 'autoJoin' | 'sync';

interface Options {
  /** Read the availability again (auto-join changed, a connection finished). */
  onChanged: () => void;
  fallbackError: string;
}

/**
 * Google Calendar for the CRM note taker: connect (the Google consent page
 * opens in the browser), send the bot to calendar meetings on its own, read
 * the calendar now, and disconnect it — the portal's calendar card.
 */
export function useCalendar({ onChanged, fallbackError }: Readonly<Options>) {
  const [busy, setBusy] = useState<CalendarTask | null>(null);
  const [error, setError] = useState<string | null>(null);
  /** How many meetings the last Sync now added. */
  const [synced, setSynced] = useState<number | null>(null);

  const attempt = async (task: CalendarTask, work: () => Promise<void>) => {
    setBusy(task);
    setError(null);
    try {
      await work();
    } catch (err) {
      setError(errorMessage(err, fallbackError));
    } finally {
      setBusy(null);
    }
  };

  const connect = () =>
    attempt('connect', async () => {
      const { connectNotetakerCalendar } = await gqlRequest(
        CrmAppNotetakerConnectCalendarDocument,
        { source: 'CRM' },
      );
      await Linking.openURL(connectNotetakerCalendar);
    });

  const disconnect = () =>
    attempt('disconnect', async () => {
      await gqlRequest(CrmAppNotetakerDisconnectCalendarDocument);
      onChanged();
    });

  const setAutoJoin = (enabled: boolean) =>
    attempt('autoJoin', async () => {
      await gqlRequest(CrmAppNotetakerAutoJoinDocument, { source: 'CRM', enabled });
      onChanged();
    });

  const sync = () =>
    attempt('sync', async () => {
      setSynced(null);
      const { syncNotetakerCalendar } = await gqlRequest(CrmAppNotetakerSyncCalendarDocument, {
        source: 'CRM',
      });
      setSynced(syncNotetakerCalendar);
      onChanged();
    });

  return { busy, error, synced, connect, disconnect, setAutoJoin, sync };
}
