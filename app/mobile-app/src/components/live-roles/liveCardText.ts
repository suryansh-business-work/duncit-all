import type { Translator } from '@duncit/i18n';

import {
  livePlace,
  untilStart,
  venueNames,
  type LivePod,
  type LiveRoleGroup,
} from '@/utils/live-roles';

import { ROLE_META } from './liveRoleMeta';

export interface LiveCardText {
  /** The small line over the title. */
  line: string;
  title: string;
  sub: string;
  /** The word on the card's button; null draws the QR mark instead. */
  action: string | null;
}

interface Readers {
  t: Translator['t'];
  formatTime: (iso: string) => string;
  now: number;
}

/** The guest's own card: how long until it starts, then when and where. */
function ticketText(pods: readonly LivePod[], { t, formatTime, now }: Readers): LiveCardText {
  const pod = pods[0]!;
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
function crowdLine(group: LiveRoleGroup, t: Translator['t']): string {
  const venues = venueNames(group.pods);
  const pod = group.pods[0]!;
  let where = venues[0] ?? '';
  if (venues.length > 1) {
    where = t('mweb.liveRoles.venueCount', { vars: { count: venues.length } });
  } else if (group.role === 'venue' && group.pods.length === 1) {
    // The venue owner knows the venue; the space inside it is the news.
    where = pod.space_name || where;
  }
  const guests = group.pods.reduce((total, each) => total + each.guest_count, 0);
  const booked =
    guests === 1
      ? t('mweb.liveRoles.guestOne')
      : t('mweb.liveRoles.guestTotal', { vars: { count: guests } });
  return [where, booked].filter(Boolean).join(' · ');
}

/** What one role's card says. */
export function liveCardText(group: LiveRoleGroup, readers: Readers): LiveCardText {
  const { role, pods } = group;
  if (role === 'ticket') return ticketText(pods, readers);
  const { t } = readers;
  const pod = pods[0]!;
  const many = pods.length > 1;
  const attendance = role === 'host' && !many;
  const word = role === 'venue' ? t('mweb.liveRoles.open') : t('mweb.liveRoles.view');
  return {
    line: t(ROLE_META[role].labelKey),
    title: many ? t('mweb.liveRoles.eventsRunning', { vars: { count: pods.length } }) : pod.title,
    sub: attendance
      ? t('mweb.liveRoles.attendanceLine', {
          vars: { present: pod.attended_count, total: pod.guest_count },
        })
      : crowdLine(group, t),
    action: role === 'host' ? null : word,
  };
}
