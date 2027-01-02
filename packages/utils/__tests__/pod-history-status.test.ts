import { describe, expect, it } from 'vitest';
import { podHistoryStatusKey } from '../src';

const past = '2020-01-01T10:00:00.000Z';
const future = '2999-01-01T10:00:00.000Z';
const attended = { attended: true } as never;

describe('podHistoryStatusKey', () => {
  it('names each booking status', () => {
    const pod = { pod_date_time: future, pod_type: 'PAID' };
    expect(podHistoryStatusKey({ status: 'JOINED', pod })).toBe('mweb.podHistory.statusJoined');
    expect(podHistoryStatusKey({ status: 'BACKOUT_IN_PROCESS', pod })).toBe(
      'mweb.podHistory.statusBackoutInProcess'
    );
    expect(podHistoryStatusKey({ status: 'BACKED_OUT', pod })).toBe('mweb.podHistory.statusBackedOut');
    expect(podHistoryStatusKey({ status: 'JOINED' })).toBe('mweb.podHistory.statusJoined');
  });

  it('says Visited only for somebody checked in at a pod that has happened', () => {
    const pod = { pod_date_time: past, pod_type: 'PAID' };
    expect(podHistoryStatusKey({ status: 'JOINED', participation: attended, pod })).toBe(
      'mweb.podHistory.statusVisited'
    );
    expect(podHistoryStatusKey({ status: 'JOINED', pod })).toBe('mweb.podHistory.statusJoined');
  });

  it('calls a left free pod a cancelled spot', () => {
    const pod = { pod_date_time: future, pod_type: 'FREE' };
    expect(podHistoryStatusKey({ status: 'BACKED_OUT', pod })).toBe(
      'mweb.podHistory.statusSpotCancelled'
    );
  });
});
