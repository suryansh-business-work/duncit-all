import { attendeeLines, displayName, fillTemplate, hostLines, memberNames, renderAnnouncement, renderCancellation, renderWelcome, type AnnouncementData, type AnnouncementPerson } from '../../clubWa.announce';

const person = (first: string, last = '', display: AnnouncementPerson['display'] = 'FIRST_NAME', seats = 1): AnnouncementPerson => ({ first_name: first, last_name: last, display, seats });

const data = (over: Partial<AnnouncementData> = {}): AnnouncementData => ({
  club_name: 'Lucknow Sketchers',
  pod_name: 'Sunday Sketch Walk',
  pod_date: '07 Dec 2026',
  start_time: '10:00 AM',
  end_time: '12:00 PM',
  total_spots: 10,
  price_or_free: 'FREE',
  pod_url: 'https://mweb.duncit.com/club/sketchers/pod/walk',
  venue_name: 'Cafe Arabica',
  google_maps_url: 'https://www.google.com/maps/search/?api=1&query=Cafe%20Arabica',
  hosts: [person('Meera', 'Rao')],
  attendees: [person('Asha', 'Verma'), person('Ravi', 'Singh', 'FULL_NAME', 2), person('Kiran', 'Das', 'ANONYMOUS')],
  confirmed_spots: 5,
  remaining_spots: 5,
  ...over,
});

describe('displayName', () => {
  it.each([
    ['FIRST_NAME', 'Asha'],
    ['FULL_NAME', 'Asha Verma'],
    ['ANONYMOUS', null],
  ] as const)('shows %s as %p', (display, expected) => {
    expect(displayName(person('Asha', 'Verma', display))).toBe(expected);
  });

  it('never names somebody without a first name, and tidies spaces', () => {
    expect(displayName(person('  ', 'Verma', 'FULL_NAME'))).toBeNull();
    expect(displayName(person(' Asha ', '  Verma ', 'FULL_NAME'))).toBe('Asha Verma');
  });
});

describe('the lists', () => {
  it('numbers every booking, counts friends, and keeps anonymous people as guests', () => {
    expect(attendeeLines(data().attendees)).toBe('1. Asha\n2. Ravi Singh +1\n3. Guest');
  });

  it('names every host, or calls them Host', () => {
    expect(hostLines([person('Meera'), person('Dev', '', 'ANONYMOUS')])).toBe('Meera - 🙋 Host\nHost - 🙋 Host');
  });
});

describe('renderAnnouncement', () => {
  it('follows the club announcement layout with real values', () => {
    const text = renderAnnouncement(data());
    expect(text.startsWith('🎨 Lucknow Sketchers\n\nSunday Sketch Walk')).toBe(true);
    expect(text).toContain('🕐 Time: 10:00 AM - 12:00 PM');
    expect(text).toContain('💸 Community fee: FREE');
    expect(text).toContain('Meera - 🙋 Host\n\n1. Asha\n2. Ravi Singh +1\n3. Guest');
    expect(text).toContain('Confirmed: 5/10');
    expect(text).toContain('Available spots: 5');
    expect(text.endsWith('Powered by Duncit')).toBe(true);
  });

  it('says Open for a pod with no limit, and leaves no gap where there is no attendee yet', () => {
    const text = renderAnnouncement(data({ total_spots: 0, attendees: [] }));
    expect(text).toContain('👥 Total spots: Open');
    expect(text).toContain('Available spots: Open');
    expect(text).not.toMatch(/\n{3,}/);
  });

  it('uses a club template, keeping unknown names visible so the preview shows the mistake', () => {
    expect(renderAnnouncement(data(), '{{pod_name}} by {{host_name}} — {{nope}}')).toBe('Sunday Sketch Walk by Meera — {{nope}}');
    expect(renderAnnouncement(data(), '')).toContain('🎨 Lucknow Sketchers');
  });

  it('never carries a phone number, an email or a payment reference', () => {
    expect(renderAnnouncement(data())).not.toMatch(/@|\+?\d{10}|pay_/);
  });
});

describe('welcome and cancellation', () => {
  it.each([
    [[], ''],
    [[person('Asha')], 'Asha'],
    [[person('Asha'), person('Ravi')], 'Asha and Ravi'],
    [[person('Asha'), person('Ravi'), person('Kiran', '', 'ANONYMOUS')], 'Asha, Ravi and 1 new member'],
    [[person('A', '', 'ANONYMOUS'), person('B', '', 'ANONYMOUS')], '2 new members'],
  ])('names who joined: %#', (members, expected) => {
    expect(memberNames(members)).toBe(expected);
  });

  it('welcomes into the club, and announces a cancellation', () => {
    expect(renderWelcome('Lucknow Sketchers', [person('Asha')])).toBe('👋 Welcome to Lucknow Sketchers!\n\nAsha just joined the club.\n\nPowered by Duncit');
    expect(renderCancellation(data())).toContain('Sunday Sketch Walk on 07 Dec 2026 at 10:00 AM is cancelled.');
  });

  it('fills spaced placeholders too', () => {
    expect(fillTemplate('{{ club_name }}!', { club_name: 'X' })).toBe('X!');
  });
});
