import type { AttendeeNameDisplay } from './clubWa.constants';

/**
 * The words of a club WhatsApp message, from data already loaded. Pure: no
 * database, no clock, so a preview and a real send are the same text.
 *
 * Nothing private goes into a group: no phone number, no email, no payment
 * reference, no amount anybody paid. A member's name is shown the way they
 * chose (first name by default) or not at all.
 */

export interface AnnouncementPerson {
  first_name: string;
  last_name: string;
  display: AttendeeNameDisplay;
  /** Seats this booking holds: one name, "+2" for the friends they brought. */
  seats: number;
}

export interface AnnouncementData {
  club_name: string;
  pod_name: string;
  pod_date: string;
  start_time: string;
  end_time: string;
  /** 0 = no limit. */
  total_spots: number;
  /** "FREE", or the fee as the app shows it. */
  price_or_free: string;
  pod_url: string;
  venue_name: string;
  google_maps_url: string;
  hosts: AnnouncementPerson[];
  attendees: AnnouncementPerson[];
  confirmed_spots: number;
  remaining_spots: number;
}

export const DEFAULT_ANNOUNCEMENT_TEMPLATE = [
  '🎨 {{club_name}}',
  '',
  '{{pod_name}}',
  '',
  '📅 Date: {{pod_date}}',
  '',
  '🕐 Time: {{start_time}} - {{end_time}}',
  '',
  '👥 Total spots: {{total_spots}}',
  '',
  '💸 Community fee: {{price_or_free}}',
  '',
  '🔗 Register (full info inside):',
  '{{pod_url}}',
  '',
  '📍 Location: {{venue_name}}',
  '{{google_maps_url}}',
  '',
  'People who are coming:',
  '',
  '{{host_lines}}',
  '',
  '{{numbered_confirmed_attendee_list}}',
  '',
  'Confirmed: {{confirmed_spots}}/{{total_spots}}',
  '',
  'Available spots: {{remaining_spots}}',
  '',
  'Powered by Duncit',
].join('\n');

export const DEFAULT_WELCOME_TEMPLATE = ['👋 Welcome to {{club_name}}!', '', '{{member_names}} just joined the club.', '', 'Powered by Duncit'].join('\n');

/** The variables a template may use; anything else is left as typed. */
export const ANNOUNCEMENT_VARIABLES = [
  'club_name',
  'pod_name',
  'pod_date',
  'start_time',
  'end_time',
  'total_spots',
  'price_or_free',
  'pod_url',
  'venue_name',
  'google_maps_url',
  'host_lines',
  'host_name',
  'numbered_confirmed_attendee_list',
  'confirmed_spots',
  'remaining_spots',
] as const;

export const WELCOME_VARIABLES = ['club_name', 'member_names'] as const;

const clean = (value: string): string => value.replaceAll(/\s+/g, ' ').trim();

/** How one person appears, by their own choice. Null: they are counted, not named. */
export function displayName(person: Pick<AnnouncementPerson, 'first_name' | 'last_name' | 'display'>): string | null {
  const first = clean(person.first_name);
  if (person.display === 'ANONYMOUS' || !first) return null;
  if (person.display === 'FULL_NAME') return clean(`${first} ${person.last_name}`);
  return first;
}

const withGuests = (name: string, seats: number): string => (seats > 1 ? `${name} +${seats - 1}` : name);

/** "1. Asha", "2. Guest", "3. Ravi +1": every confirmed booking, numbered. */
export function attendeeLines(attendees: readonly AnnouncementPerson[]): string {
  return attendees.map((person, index) => `${index + 1}. ${withGuests(displayName(person) ?? 'Guest', person.seats)}`).join('\n');
}

export function hostLines(hosts: readonly AnnouncementPerson[]): string {
  return hosts.map((host) => `${displayName(host) ?? 'Host'} - 🙋 Host`).join('\n');
}

const spots = (total: number): string => (total > 0 ? String(total) : 'Open');

/** Replaces {{name}} with its value; an unknown name stays as typed so a person sees it in the preview. */
export function fillTemplate(template: string, values: Readonly<Record<string, string>>): string {
  return template.replaceAll(/\{\{\s*([a-z_]+)\s*\}\}/g, (whole, name: string) => (name in values ? values[name] : whole));
}

/** Blank lines that only separated something empty collapse, so a pod without a venue reads cleanly. */
const tidy = (text: string): string => text.replaceAll(/\n{3,}/g, '\n\n').trim();

export function announcementValues(data: AnnouncementData): Record<string, string> {
  return {
    club_name: data.club_name,
    pod_name: data.pod_name,
    pod_date: data.pod_date,
    start_time: data.start_time,
    end_time: data.end_time,
    total_spots: spots(data.total_spots),
    price_or_free: data.price_or_free,
    pod_url: data.pod_url,
    venue_name: data.venue_name,
    google_maps_url: data.google_maps_url,
    host_lines: hostLines(data.hosts),
    host_name: data.hosts.map((host) => displayName(host) ?? 'Host').join(', '),
    numbered_confirmed_attendee_list: attendeeLines(data.attendees),
    confirmed_spots: String(data.confirmed_spots),
    remaining_spots: data.total_spots > 0 ? String(data.remaining_spots) : 'Open',
  };
}

export const renderAnnouncement = (data: AnnouncementData, template = DEFAULT_ANNOUNCEMENT_TEMPLATE): string =>
  tidy(fillTemplate(template || DEFAULT_ANNOUNCEMENT_TEMPLATE, announcementValues(data)));

/** "Asha, Ravi and 2 others": named members first, the rest counted. */
export function memberNames(members: readonly Pick<AnnouncementPerson, 'first_name' | 'last_name' | 'display'>[]): string {
  const named = members.map(displayName).filter((name): name is string => name !== null);
  const others = members.length - named.length;
  const parts = [...named];
  if (others > 0) parts.push(others === 1 ? '1 new member' : `${others} new members`);
  if (parts.length <= 1) return parts[0] ?? '';
  return `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}`;
}

export const DEFAULT_CANCELLATION_TEMPLATE = ['❌ {{club_name}}', '', '{{pod_name}} on {{pod_date}} at {{start_time}} is cancelled.', '', 'Anyone who paid gets a refund.', '', 'Powered by Duncit'].join('\n');

export const renderCancellation = (data: Pick<AnnouncementData, 'club_name' | 'pod_name' | 'pod_date' | 'start_time'>): string =>
  tidy(fillTemplate(DEFAULT_CANCELLATION_TEMPLATE, { club_name: data.club_name, pod_name: data.pod_name, pod_date: data.pod_date, start_time: data.start_time }));

export const renderWelcome = (clubName: string, members: readonly AnnouncementPerson[], template = DEFAULT_WELCOME_TEMPLATE): string =>
  tidy(fillTemplate(template || DEFAULT_WELCOME_TEMPLATE, { club_name: clubName, member_names: memberNames(members) }));
