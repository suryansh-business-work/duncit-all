import { describe, expect, it } from 'vitest';
import { mailtoUrl, podPendingReaders, telUrl, whatsappUrl } from '../src/pod-pending-state';

const echo = (key: string) => key.replace('mweb.podPending.', '');
const readers = podPendingReaders(echo);

describe('approval badge', () => {
  it.each([
    ['APPROVED', undefined, 'approvalApproved', 'check-circle', 'success'],
    ['DECLINED', undefined, 'approvalDeclined', 'cancel', 'error'],
    ['DECLINED', 'EXPIRED', 'approvalExpired', 'cancel', 'error'],
    ['PENDING', undefined, 'approvalPending', 'schedule', 'warning'],
    [null, undefined, 'approvalPending', 'schedule', 'warning'],
  ] as const)('reads %s (%s)', (status, update, label, icon, tone) => {
    expect(readers.approvalBadge(status, undefined, update)).toEqual({ label, icon, tone });
  });
});

describe('pending banner', () => {
  it.each([
    ['PENDING', 'COUNTERED', 'bannerCounteredTitle', 'swap', 'warning'],
    ['DECLINED', 'EXPIRED', 'bannerExpiredTitle', 'timer-off', 'error'],
    ['PENDING', undefined, 'bannerTitle', 'check-circle', 'warning'],
    ['DECLINED', undefined, 'bannerDeclinedTitle', 'cancel', 'error'],
    ['APPROVED', undefined, 'bannerApprovedTitle', 'check-circle', 'success'],
  ] as const)('follows %s (%s)', (status, update, title, icon, tone) => {
    const banner = readers.pendingBannerState(status, undefined, update);
    expect(banner).toMatchObject({ title, icon, tone });
    expect(banner.body).toBe(title.replace('Title', 'Body'));
  });
});

describe('pod card status line', () => {
  it('follows the venue decision', () => {
    expect(readers.podPendingStatus('PENDING')).toBe('statusAwaitingVenue');
    expect(readers.podPendingStatus('DECLINED')).toBe('statusVenueDeclined');
    expect(readers.podPendingStatus('DECLINED', undefined, 'EXPIRED')).toBe('statusExpired');
    expect(readers.podPendingStatus('APPROVED')).toBe('statusLive');
  });

  it("uses a caller's translator over the fallback", () => {
    expect(readers.podPendingStatus('APPROVED', (key) => `t:${key}`)).toBe('t:mweb.podPending.statusLive');
    expect(readers.approvalBadge('APPROVED', () => 'Yes').label).toBe('Yes');
    expect(readers.pendingBannerState('APPROVED', () => 'Done').title).toBe('Done');
  });
});

describe('contact links', () => {
  it('builds call and mail links', () => {
    expect(telUrl('+91 98765')).toBe('tel:+91 98765');
    expect(mailtoUrl('a@b.co')).toBe('mailto:a@b.co');
  });

  it('keeps only digits for WhatsApp, and offers nothing without any', () => {
    expect(whatsappUrl('+91 98765-43210')).toBe('https://wa.me/919876543210');
    expect(whatsappUrl('n/a')).toBeNull();
  });
});
