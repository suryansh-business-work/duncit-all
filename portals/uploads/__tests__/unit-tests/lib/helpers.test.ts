import { describe, expect, it } from 'vitest';
import { errorMessage, formatCount, formatPercent } from '../../../src/lib/format';
import { MEDIA_STORE, SCAN_RISK, vocabularyColors, vocabularyLabel, vocabularyOptions } from '../../../src/lib/labels';
import { downloadUrl } from '../../../src/lib/media-url';
import { isWriterRoles } from '../../../src/lib/roles';
import { fillDayPoints } from '../../../src/pages/dashboard/dayPoints';
import { DEFAULT_DAYS, parseDays } from '../../../src/pages/dashboard/useDashboardDays';
import { pathCrumbs } from '../../../src/pages/files/FolderBreadcrumbs';
import { parseStore, storeVariable } from '../../../src/pages/files/useFilesParams';
import { eventPlace } from '../../../src/pages/files/detail/HistoryTimeline';

/** Reads keys back as they are, so a label names the key it came from. */
const t = (key: string) => key;

describe('format', () => {
  it('groups counts and treats a missing number as zero', () => {
    expect(formatCount(12345, 'en-US')).toBe('12,345');
    expect(formatCount(Number.NaN, 'en-US')).toBe('0');
  });

  it('reads a share as a whole percent, and nothing of nothing as 0%', () => {
    expect(formatPercent(40, 100, 'en-US')).toBe('40%');
    expect(formatPercent(5, 0, 'en-US')).toBe('0%');
  });

  it('takes an error’s own message, or the fallback for anything else', () => {
    expect(errorMessage(new Error('Denied'), 'fallback')).toBe('Denied');
    expect(errorMessage(new Error(''), 'fallback')).toBe('fallback');
    expect(errorMessage('plain', 'fallback')).toBe('fallback');
  });
});

describe('labels', () => {
  it('reads a known value by its key, an unknown one as itself and a blank one as Unknown', () => {
    expect(vocabularyLabel(MEDIA_STORE, 'VPS', t)).toBe('uploads.store.vps');
    expect(vocabularyLabel(MEDIA_STORE, 'imagekit', t)).toBe('uploads.store.imagekit');
    expect(vocabularyLabel(MEDIA_STORE, 'S3', t)).toBe('S3');
    expect(vocabularyLabel(MEDIA_STORE, '', t)).toBe('uploads.common.unknown');
  });

  it('gives every value its chip colour and its filter option', () => {
    expect(vocabularyColors(SCAN_RISK)).toEqual({ PENDING: 'default', LOW: 'success', MEDIUM: 'warning', HIGH: 'error' });
    expect(vocabularyOptions(MEDIA_STORE, t)).toEqual([
      { value: 'IMAGEKIT', label: 'uploads.store.imagekit' },
      { value: 'VPS', label: 'uploads.store.vps' },
    ]);
  });
});

describe('downloadUrl', () => {
  it('uses each store’s own switch and keeps what the link already carries', () => {
    expect(downloadUrl('https://server.duncit.com/media/a.mp4', 'VPS')).toBe('https://server.duncit.com/media/a.mp4?download=1');
    expect(downloadUrl('https://server.duncit.com/upload/private/a.pdf?token=x', 'VPS')).toBe(
      'https://server.duncit.com/upload/private/a.pdf?token=x&download=1',
    );
    expect(downloadUrl('https://ik.imagekit.io/duncit/a.jpg?tr=w-40', 'IMAGEKIT')).toBe('https://ik.imagekit.io/duncit/a.jpg?tr=w-40&ik-attachment=true');
  });

  it('leaves what is not a URL alone', () => {
    expect(downloadUrl('not a url', 'VPS')).toBe('not a url');
  });
});

describe('isWriterRoles', () => {
  it('lets SUPER_ADMIN and UPLOADS_MANAGER write, and nobody else', () => {
    expect(isWriterRoles(['SUPER_ADMIN'])).toBe(true);
    expect(isWriterRoles(['UPLOADS_MANAGER'])).toBe(true);
    expect(isWriterRoles(['TECH_MANAGER'])).toBe(false);
    expect(isWriterRoles(null)).toBe(false);
  });
});

describe('fillDayPoints', () => {
  const dayKey = (date: Date) => date.toISOString().slice(0, 10);
  const today = new Date('2026-10-27T06:00:00.000Z');

  it('lists every day of the window oldest first, with zeros for quiet days', () => {
    const days = fillDayPoints([{ date: '2026-10-26', uploads: 4, deletes: 1, bytes: 10 }], 3, today, dayKey);
    expect(days).toEqual([
      { date: '2026-10-25', uploads: 0, deletes: 0, bytes: 0 },
      { date: '2026-10-26', uploads: 4, deletes: 1, bytes: 10 },
      { date: '2026-10-27', uploads: 0, deletes: 0, bytes: 0 },
    ]);
  });

  it('drops days the server sent from outside the window', () => {
    expect(fillDayPoints([{ date: '2026-01-01', uploads: 9, deletes: 0, bytes: 1 }], 1, today, dayKey)).toEqual([
      { date: '2026-10-27', uploads: 0, deletes: 0, bytes: 0 },
    ]);
  });
});

describe('URL params', () => {
  it('reads only the offered windows', () => {
    expect(parseDays('7')).toBe(7);
    expect(parseDays('90')).toBe(90);
    expect(parseDays('365')).toBe(DEFAULT_DAYS);
    expect(parseDays(null)).toBe(DEFAULT_DAYS);
  });

  it('reads only the known stores, and sends every store as null', () => {
    expect(parseStore('VPS')).toBe('VPS');
    expect(parseStore('vps')).toBe('ALL');
    expect(parseStore(null)).toBe('ALL');
    expect(storeVariable('ALL')).toBeNull();
    expect(storeVariable('IMAGEKIT')).toBe('IMAGEKIT');
  });

  it('splits a folder path into its crumbs', () => {
    expect(pathCrumbs('/production/pods/p1')).toEqual([
      { name: 'production', path: '/production' },
      { name: 'pods', path: '/production/pods' },
      { name: 'p1', path: '/production/pods/p1' },
    ]);
    expect(pathCrumbs('/')).toEqual([]);
  });
});

describe('eventPlace', () => {
  it('joins the origin and the surface, and says Unknown when neither is known', () => {
    expect(eventPlace({ origin: 'admin.duncit.com', surface: 'PORTALS' }, t)).toBe('admin.duncit.com · uploads.surface.portals');
    expect(eventPlace({ origin: '', surface: 'MOBILE' }, t)).toBe('uploads.surface.mobile');
    expect(eventPlace({ origin: '', surface: '' }, t)).toBe('uploads.common.unknown');
  });
});
