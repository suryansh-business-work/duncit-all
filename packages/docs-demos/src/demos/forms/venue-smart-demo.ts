import {
  addVenueCameraDefaults,
  makeAddVenueCameraSchema,
  makeVenueTableSchema,
  toVenueCameraInput,
  venueTableFormDefaults,
  type AddVenueCameraValues,
  type VenueTableFormValues,
} from '@duncit/forms/schemas';
import type { z } from 'zod';
import { defineDemo } from '../../types';

const t = (key: string) => key;

const verdict = (result: z.ZodSafeParseResult<unknown>) =>
  result.success ? result.data : result.error.issues.map((issue) => `${issue.path.map(String).join('.')} — ${issue.message}`);

/** Venue Studio → Tables → Add table, and the Partners portal's Tables page. */
export const venueTableDemo = defineDemo<VenueTableFormValues>({
  id: 'venue-smart-table',
  title: 'A Venue Smart table — label, seats, area and floor, the limits the server checks',
  note: 'Set seats to 0 or 51 and the range is named; a label over 12 characters, or with a symbol, is refused.',
  mock: { ...venueTableFormDefaults(null), label: 'T4', seats: '4', area: 'Patio', floor: 'Ground' },
  compute: (mock) => ({ Verdict: verdict(makeVenueTableSchema(t).safeParse(mock)) }),
});

/** Venue Studio → Cameras → Add camera, step three, for a network camera. */
export const addVenueCameraDemo = defineDemo<AddVenueCameraValues>({
  id: 'venue-smart-add-camera',
  title: 'Adding a network camera — a LAN address only, never a username or password',
  note: 'Set host to a public address (8.8.8.8) or put user=admin in the path and it is refused. Camera passwords are typed on the phone that runs the camera and never leave it.',
  mock: {
    ...addVenueCameraDefaults(),
    kind: 'RTSP',
    purpose: 'ENTRY',
    name: 'Front door',
    device_id: 'device-1',
    host: '192.168.1.40',
    port: '554',
    path: '/stream1',
  },
  compute: (mock) => {
    const result = makeAddVenueCameraSchema(t).safeParse(mock);
    return {
      Verdict: verdict(result),
      Sent: result.success ? toVenueCameraInput(mock, 'venue-1', { phone: 'PHONE', entry: 'ENTRY' }) : null,
    };
  },
});
