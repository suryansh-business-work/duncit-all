import {
  frameLineLength,
  isUsableFrameZone,
  isVenueInsightRangeTooLong,
  spacedVenuePairingCode,
  VENUE_LINE_MIN_LENGTH,
  venueAddCameraKinds,
  venueFootfallHourlyBars,
  venuePairingClock,
  type VenueFramePoint,
} from '@duncit/utils';
import { defineDemo, type PackageDemo } from '../../types';

interface PairingMock {
  /** The code createVenuePairingCode returned. */
  code: string;
  /** Seconds until expires_at. */
  secondsLeft: number;
}

interface DrawingMock {
  line: { from: VenueFramePoint; to: VenueFramePoint };
  zone: { from: VenueFramePoint; to: VenueFramePoint };
}

interface CamerasMock {
  /** The Venue Smart flags that are on. */
  on: string[];
}

interface ReportMock {
  range: { from: string; to: string };
  hourly: { local_hour: number; in: number }[];
}

export const venueSmartDemos: PackageDemo[] = [
  defineDemo<PairingMock>({
    id: 'venue-smart-pairing-code',
    title: 'Pairing a device — the six-digit code and its countdown, on the app and the Partners portal',
    note: 'Set secondsLeft to 0: the clock reads 0:00 and the screens offer a new code.',
    mock: { code: '004213', secondsLeft: 75 },
    compute: ({ code, secondsLeft }) => ({ shown: spacedVenuePairingCode(code), clock: venuePairingClock(secondsLeft) }),
  }),
  defineDemo<DrawingMock>({
    id: 'venue-smart-drawing',
    title: 'Drawing on the camera picture — a counting line and a table zone, in fractions of the frame',
    note: `Shorten the line below ${VENUE_LINE_MIN_LENGTH} of the picture and it cannot be saved; a zone narrower than 0.03 on either side is a slip of the finger.`,
    mock: {
      line: { from: { x: 0.2, y: 0.5 }, to: { x: 0.8, y: 0.5 } },
      zone: { from: { x: 0.1, y: 0.1 }, to: { x: 0.12, y: 0.4 } },
    },
    compute: ({ line, zone }) => ({
      lineLongEnough: frameLineLength(line.from, line.to) >= VENUE_LINE_MIN_LENGTH,
      zoneUsable: isUsableFrameZone(zone.from, zone.to),
    }),
  }),
  defineDemo<CamerasMock>({
    id: 'venue-smart-camera-kinds',
    title: 'Adding a camera — only the kinds whose flag is on',
    note: 'Add venue_smart_network_cameras to on and the IP, RTSP and recorder kinds appear.',
    mock: { on: ['venue_smart_phone_cameras'] },
    compute: ({ on }) => ({ kinds: venueAddCameraKinds((flag) => on.includes(flag)) }),
  }),
  defineDemo<ReportMock>({
    id: 'venue-smart-report',
    title: 'Reports — visitors by hour, and the longest range the server reads',
    note: 'Move range.to past 92 days after range.from and the report asks for a shorter period.',
    mock: {
      range: { from: '2026-12-01T00:00:00.000Z', to: '2026-12-08T00:00:00.000Z' },
      hourly: [
        { local_hour: 18, in: 4 },
        { local_hour: 20, in: 9 },
        { local_hour: 18, in: 2 },
      ],
    },
    compute: ({ range, hourly }) => ({ tooLong: isVenueInsightRangeTooLong(range), bars: venueFootfallHourlyBars(hourly) }),
  }),
];
