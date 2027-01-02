import { useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { logs } from '@duncit/logs';
import {
  watchVenueRequests,
  type VenueRequestWatch,
  type WaitingRow,
  type WatchedRow,
} from '@duncit/utils';

interface Source<Row extends WatchedRow> {
  load: () => Promise<readonly Row[]>;
  /** Which of the read rows wait on this reader. */
  waiting: (rows: readonly Row[]) => readonly Row[];
  /** Names a failed read in the logs. */
  component: string;
}

/**
 * A waiting list, re-read while `enabled`: on an interval, on a screen change and
 * on return. `source` is module-level. RN twin of mWeb's useRequestWatch.
 */
export function useRequestWatch<Row extends WatchedRow>(
  enabled: boolean,
  routeName: string,
  source: Source<Row>,
): WaitingRow<Row>[] {
  const [rows, setRows] = useState<WaitingRow<Row>[]>([]);
  const watch = useRef<VenueRequestWatch | null>(null);

  useEffect(() => {
    if (!enabled) return undefined;
    const current = watchVenueRequests<Row>({
      load: source.load,
      waiting: source.waiting,
      onRows: setRows,
      onError: (error) => logs.mobileApp.warn(source.component, 'load', { error }),
      isVisible: () => AppState.currentState === 'active',
    });
    watch.current = current;
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') current.refreshIfStale();
    });
    current.refresh();
    return () => {
      sub.remove();
      current.stop();
      watch.current = null;
      setRows([]);
    };
  }, [enabled, source]);

  useEffect(() => {
    watch.current?.refreshIfStale();
  }, [routeName]);

  return rows;
}
