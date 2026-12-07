/**
 * SOS and callback Slack hooks. What matters: the SOS / callback page link, the
 * ticket number as reference, the member's own words as summary, the contact
 * phone winning over the account phone, a map link only when the phone sent a
 * fix, and the pod start shown in the app's date format (blank when unknown).
 */
const queueSlackAlert = jest.fn();
jest.mock('@modules/platform/slack/alerts/slackAlert.notify', () => ({
  queueSlackAlert: (...args: unknown[]) => queueSlackAlert(...args),
}));

import { appDateTime } from '@utils/app-time';
import { announceCallback, announceSos } from '../../bouncer.slack';

const F = (key: string) => `email.slackAlert.field.${key}`;
const STARTS = new Date('2026-12-20T13:00:00.000Z');

beforeEach(() => queueSlackAlert.mockReset());

describe('announceSos', () => {
  it('announces the SOS with every pod detail and a Google Maps link', () => {
    announceSos({
      id: 's1',
      ticket_no: 'SOS-1',
      message: 'Need help',
      user: { name: 'Asha', phone: '+910000000001' },
      contact_phone: '+910000000002',
      pod: { title: 'Pottery', venue_name: 'Clay Cafe', club_name: 'Makers', starts_at: STARTS },
      location: { lat: 26.85, lng: 80.95 },
    });
    expect(queueSlackAlert).toHaveBeenCalledWith({
      event: 'SUPPORT_SOS',
      entityId: 's1',
      reference: 'SOS-1',
      path: '/sos/s1',
      summary: 'Need help',
      fields: [
        { label: F('user'), value: 'Asha' },
        { label: F('phone'), value: '+910000000002' },
        { label: F('pod'), value: 'Pottery' },
        { label: F('venue'), value: 'Clay Cafe' },
        { label: F('club'), value: 'Makers' },
        { label: F('startsAt'), value: appDateTime(STARTS) },
        { label: F('location'), value: 'https://www.google.com/maps/search/?api=1&query=26.85,80.95' },
      ],
    });
    expect(appDateTime(STARTS)).not.toBe('');
  });

  it('falls back to the account phone and leaves pod, start and location blank', () => {
    announceSos({ id: 's2', ticket_no: 'SOS-2', user: { phone: '+910000000001' }, contact_phone: '', pod: null, location: null });
    expect(queueSlackAlert.mock.calls[0][0].fields).toEqual([
      { label: F('user'), value: undefined },
      { label: F('phone'), value: '+910000000001' },
      { label: F('pod'), value: undefined },
      { label: F('venue'), value: undefined },
      { label: F('club'), value: undefined },
      { label: F('startsAt'), value: '' },
      { label: F('location'), value: '' },
    ]);
  });

  it('copes with no user at all', () => {
    announceSos({ id: 's3', ticket_no: 'SOS-3' });
    const notice = queueSlackAlert.mock.calls[0][0];
    expect(notice.summary).toBeUndefined();
    expect(notice.fields[1]).toEqual({ label: F('phone'), value: undefined });
  });
});

describe('announceCallback', () => {
  it('announces the callback with its reason on the callback page', () => {
    announceCallback({
      id: 'c1',
      ticket_no: 'CB-1',
      reason: 'Refund question',
      user: { name: 'Ravi', phone: '+910000000003' },
      pod: { title: 'Yoga', starts_at: STARTS.toISOString() },
    });
    expect(queueSlackAlert).toHaveBeenCalledWith({
      event: 'SUPPORT_CALLBACK',
      entityId: 'c1',
      reference: 'CB-1',
      path: '/callbacks/c1',
      summary: 'Refund question',
      fields: [
        { label: F('user'), value: 'Ravi' },
        { label: F('phone'), value: '+910000000003' },
        { label: F('pod'), value: 'Yoga' },
        { label: F('startsAt'), value: appDateTime(STARTS) },
      ],
    });
  });

  it('prefers the contact phone and leaves the start blank without a pod', () => {
    announceCallback({ id: 'c2', ticket_no: 'CB-2', contact_phone: '+910000000004', user: null });
    expect(queueSlackAlert.mock.calls[0][0].fields).toEqual([
      { label: F('user'), value: undefined },
      { label: F('phone'), value: '+910000000004' },
      { label: F('pod'), value: undefined },
      { label: F('startsAt'), value: '' },
    ]);
  });
});
