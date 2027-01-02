/** The words a live pod's card shows, for each part a person plays in it. Shared by mWeb and the app. */

export interface LiveRoleContact {
  name: string;
  phone?: string | null;
}

/** One live pod, as any of the four parts is given it. */
export interface LiveRolePod {
  pod_id: string;
  title: string;
  image_url?: string | null;
  venue_name?: string | null;
  space_name?: string | null;
  starts_at: string;
  ends_at?: string | null;
  guest_count: number;
  attended_count: number;
  guest_names?: string[];
  host?: LiveRoleContact | null;
  venue?: LiveRoleContact | null;
  club_admin?: LiveRoleContact | null;
}

export type LiveRole = 'host' | 'venue' | 'clubAdmin' | 'ticket';

export interface LiveRoleGroup {
  role: LiveRole;
  pods: LiveRolePod[];
}

type LiveTranslate = (key: string, options?: { vars?: Record<string, string | number> }) => string;

/** The words that head each role's card and its sheet. */
export const ROLE_META: Readonly<Record<LiveRole, { labelKey: string }>> = {
  host: { labelKey: 'mweb.liveRoles.hostingNow' },
  venue: { labelKey: 'mweb.liveRoles.venueLabel' },
  clubAdmin: { labelKey: 'mweb.liveRoles.clubsLive' },
  ticket: { labelKey: 'mweb.liveRoles.ticketLabel' },
};

/** The space inside the venue, the venue, or both: "Rooftop · Blue Tokai". */
export const livePlace = (pod: Pick<LiveRolePod, 'space_name' | 'venue_name'>): string =>
  [pod.space_name, pod.venue_name].filter(Boolean).join(' · ');

/** How long until a pod starts; null once it has (or when the time cannot be read). */
export function untilStart(startsAt: string, now: number): { hours: number; minutes: number } | null {
  const total = Math.ceil((new Date(startsAt).getTime() - now) / 60_000);
  if (!(total > 0)) return null;
  return { hours: Math.floor(total / 60), minutes: total % 60 };
}

/** Where a role's pods are: each venue's name, once. */
export function venueNames(pods: readonly LiveRolePod[]): string[] {
  return [...new Set(pods.flatMap((pod) => (pod.venue_name ? [pod.venue_name] : [])))];
}

export interface LiveCardText {
  /** The small line over the title. */
  line: string;
  title: string;
  sub: string;
  /** The word on the card's button; null draws the QR mark instead. */
  action: string | null;
}

interface Readers {
  t: LiveTranslate;
  formatTime: (iso: string) => string;
  now: number;
}

/** A group is only made for a part with something live, so it always has a first pod. */
const firstPod = (pods: readonly LiveRolePod[]): LiveRolePod => pods[0] as LiveRolePod;

/** The guest's own card: how long until it starts, then when and where. */
function ticketText(pods: readonly LiveRolePod[], { t, formatTime, now }: Readers): LiveCardText {
  const pod = firstPod(pods);
  const wait = untilStart(pod.starts_at, now);
  let line = t('mweb.liveRoles.barLabel');
  if (wait) {
    line = wait.hours
      ? t('mweb.liveRoles.startsInHours', { vars: wait })
      : t('mweb.liveRoles.startsInMinutes', { vars: { minutes: wait.minutes } });
  }
  if (pods.length > 1) {
    const title = t('mweb.liveRoles.eventCount', { vars: { count: pods.length } });
    return { line, title, sub: '', action: null };
  }
  const sub = [formatTime(pod.starts_at), livePlace(pod)].filter(Boolean).join(' · ');
  return { line, title: pod.title, sub, action: null };
}

/** Where a job's pods are and how many are booked: "Kala Studio · 36 guests". */
function crowdLine(group: LiveRoleGroup, t: LiveTranslate): string {
  const venues = venueNames(group.pods);
  const pod = firstPod(group.pods);
  let where = venues[0] ?? '';
  if (venues.length > 1) {
    where = t('mweb.liveRoles.venueCount', { vars: { count: venues.length } });
  } else if (group.role === 'venue' && group.pods.length === 1) {
    // The venue owner knows the venue; the space inside it is the news.
    where = pod.space_name || where;
  }
  const guests = group.pods.reduce((total, each) => total + each.guest_count, 0);
  const booked =
    guests === 1 ? t('mweb.liveRoles.guestOne') : t('mweb.liveRoles.guestTotal', { vars: { count: guests } });
  return [where, booked].filter(Boolean).join(' · ');
}

/** What one role's card says. mWeb and the app read the same words. */
export function liveCardText(group: LiveRoleGroup, readers: Readers): LiveCardText {
  const { role, pods } = group;
  if (role === 'ticket') return ticketText(pods, readers);
  const { t } = readers;
  const pod = firstPod(pods);
  const many = pods.length > 1;
  const attendance = role === 'host' && !many;
  const word = role === 'venue' ? t('mweb.liveRoles.open') : t('mweb.liveRoles.view');
  return {
    line: t(ROLE_META[role].labelKey),
    title: many ? t('mweb.liveRoles.eventsRunning', { vars: { count: pods.length } }) : pod.title,
    sub: attendance
      ? t('mweb.liveRoles.attendanceLine', { vars: { present: pod.attended_count, total: pod.guest_count } })
      : crowdLine(group, t),
    action: role === 'host' ? null : word,
  };
}
