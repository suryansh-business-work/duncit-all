import { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router';
import { logs } from '@duncit/logs';
import { watchVenueRequests, type VenueRequestWatch, type WaitingRow, type WatchedRow } from '@duncit/utils';

const isVisible = () => document.visibilityState === 'visible';

interface Source<Row extends WatchedRow> {
  load: () => Promise<readonly Row[]>;
  /** Which of the read rows wait on this reader. */
  waiting: (rows: readonly Row[]) => readonly Row[];
  /** Names a failed read in the logs. */
  component: string;
}

/** A waiting list, re-read while `enabled`: on an interval, on a page change and on return. `source` is module-level. */
export function useRequestWatch<Row extends WatchedRow>(enabled: boolean, source: Source<Row>): WaitingRow<Row>[] {
  const [rows, setRows] = useState<WaitingRow<Row>[]>([]);
  const { pathname } = useLocation();
  const watch = useRef<VenueRequestWatch | null>(null);

  useEffect(() => {
    if (!enabled) return undefined;
    const current = watchVenueRequests<Row>({
      load: source.load,
      waiting: source.waiting,
      onRows: setRows,
      onError: (error) => logs.mWeb.warn(source.component, 'load', { error }),
      isVisible,
    });
    watch.current = current;
    const onReturn = () => {
      if (isVisible()) current.refreshIfStale();
    };
    globalThis.addEventListener('focus', onReturn);
    document.addEventListener('visibilitychange', onReturn);
    current.refresh();
    return () => {
      globalThis.removeEventListener('focus', onReturn);
      document.removeEventListener('visibilitychange', onReturn);
      current.stop();
      watch.current = null;
      setRows([]);
    };
  }, [enabled, source]);

  useEffect(() => {
    watch.current?.refreshIfStale();
  }, [pathname]);

  return rows;
}
