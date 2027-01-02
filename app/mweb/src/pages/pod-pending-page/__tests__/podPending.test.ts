import { describe, expect, it } from 'vitest';
import {
  approvalBadge,
  mailtoUrl,
  pendingBannerState,
  pendingPodImage,
  podPendingStatus,
  telUrl,
  venueMapUrl,
  whatsappUrl,
} from '../podPending';

const venue = {
  venue_id: 'v1',
  venue_name: 'The Loft',
  contact_person: null,
  phone: null,
  email: null,
  address: '12 Main St',
  lat: null as number | null,
  lng: null as number | null,
};

describe('pod-pending helpers (native twin, rule 27)', () => {
  it('picks the first still, and null when the cover has no image to show', () => {
    expect(pendingPodImage([{ url: 'a.mp4', type: 'VIDEO' }, { url: 'b.jpg', type: 'IMAGE' }])).toBe(
      'b.jpg',
    );
    expect(pendingPodImage([{ url: 'c.jpg', type: 'IMAGE' }, { url: 'd.jpg', type: 'IMAGE' }])).toBe(
      'c.jpg',
    );
    // A video cannot be painted into an <img>, so a video-only cover has no still.
    expect(pendingPodImage([{ url: 'a.mp4', type: 'VIDEO' }])).toBeNull();
    expect(pendingPodImage([])).toBeNull();
  });

  it('maps every approval state to a badge and a status line', () => {
    expect(approvalBadge('APPROVED')).toEqual({
      label: 'Approved',
      icon: 'check-circle',
      tone: 'success',
    });
    expect(approvalBadge('DECLINED')).toEqual({ label: 'Declined', icon: 'cancel', tone: 'error' });
    expect(approvalBadge('PENDING')).toEqual({
      label: 'Pending Approval',
      icon: 'schedule',
      tone: 'warning',
    });
    expect(podPendingStatus('PENDING')).toBe('Awaiting venue approval');
    expect(podPendingStatus('DECLINED')).toBe('Venue declined your slot request');
    expect(podPendingStatus('APPROVED')).toBe('Live');
  });

  it('words a counter and an auto-cancel apart from a wait and a refusal', () => {
    expect(pendingBannerState('PENDING', undefined, 'COUNTERED')).toMatchObject({
      title: 'The venue sent a counter offer.',
      icon: 'swap',
      tone: 'warning',
    });
    expect(pendingBannerState('DECLINED', undefined, 'EXPIRED')).toMatchObject({
      title: 'Your request was cancelled automatically.',
      icon: 'timer-off',
      tone: 'error',
    });
    // An update only speaks for the state it belongs to.
    expect(pendingBannerState('APPROVED', undefined, 'COUNTERED').tone).toBe('success');
    expect(pendingBannerState('DECLINED', undefined, 'REJECTED').icon).toBe('cancel');
    expect(pendingBannerState('PENDING', undefined, 'EXPIRED').icon).toBe('check-circle');
    expect(approvalBadge('DECLINED', undefined, 'EXPIRED')).toEqual({ label: 'Timed out', icon: 'cancel', tone: 'error' });
    expect(podPendingStatus('DECLINED', undefined, 'EXPIRED')).toBe('Cancelled: time ran out');
  });

  it('builds a map link from coordinates when geocoded, else name + address', () => {
    expect(venueMapUrl({ ...venue, lat: 12.9, lng: 77.6 })).toContain('query=12.9%2C77.6');
    expect(venueMapUrl(venue)).toContain('query=The%20Loft%2C%2012%20Main%20St');
    expect(venueMapUrl({ ...venue, venue_name: '', address: null })).toBeNull();
  });

  it('builds the contact deep links, stripping non-digits for WhatsApp', () => {
    expect(telUrl('+91 98765 43210')).toBe('tel:+91 98765 43210');
    expect(mailtoUrl('a@b.com')).toBe('mailto:a@b.com');
    expect(whatsappUrl('+91 98765 43210')).toBe('https://wa.me/919876543210');
    expect(whatsappUrl('--')).toBeNull();
  });
});
