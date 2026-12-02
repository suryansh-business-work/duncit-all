import { createHash } from 'node:crypto';
import type { Types } from 'mongoose';
import { renderAnnouncement, renderCancellation, renderWelcome } from './clubWa.announce';
import { ANNOUNCEMENT_TRIGGERS } from './clubWa.constants';
import { loadCancelledPod, loadPeople, loadPodAnnouncement, toPerson } from './clubWa.data';
import type { IClubWaEvent, IClubWaSettings } from './clubWa.model';

/**
 * Pending events, grouped into what one message would be about: everybody who
 * joined the club becomes one welcome; every booking change of one pod becomes
 * one announcement with its latest list; a cancellation is its own message.
 */

export type SubjectKind = 'WELCOME' | 'ANNOUNCEMENT' | 'CANCELLATION';

export interface Subject {
  /** "welcome", "pod:<id>" or "cancel:<id>": what the last-sent hash is kept under. */
  key: string;
  kind: SubjectKind;
  pod_id: Types.ObjectId | null;
  events: IClubWaEvent[];
}

const keyOf = (event: IClubWaEvent): { key: string; kind: SubjectKind } | null => {
  if (event.trigger === 'MEMBER_JOINED') return { key: 'welcome', kind: 'WELCOME' };
  if (!event.pod_id) return null;
  if (event.trigger === 'POD_CANCELLED') return { key: `cancel:${String(event.pod_id)}`, kind: 'CANCELLATION' };
  return ANNOUNCEMENT_TRIGGERS.has(event.trigger) ? { key: `pod:${String(event.pod_id)}`, kind: 'ANNOUNCEMENT' } : null;
};

/** Oldest first, so nothing waits behind newer news. Events that make no message are returned apart. */
export function groupSubjects(events: readonly IClubWaEvent[]): { subjects: Subject[]; orphans: IClubWaEvent[] } {
  const subjects = new Map<string, Subject>();
  const orphans: IClubWaEvent[] = [];
  const sorted = [...events].sort((a, b) => a.created_at.getTime() - b.created_at.getTime());
  for (const event of sorted) {
    const found = keyOf(event);
    if (!found) {
      orphans.push(event);
      continue;
    }
    const subject = subjects.get(found.key) ?? { ...found, pod_id: event.pod_id, events: [] };
    subject.events.push(event);
    subjects.set(found.key, subject);
  }
  // A cancelled pod is announced as cancelled, not with its list.
  for (const subject of subjects.values()) {
    if (subject.kind === 'ANNOUNCEMENT' && subjects.has(`cancel:${String(subject.pod_id)}`)) {
      subjects.delete(subject.key);
      orphans.push(...subject.events);
    }
  }
  return { subjects: [...subjects.values()], orphans };
}

export interface SubjectMessage {
  text: string;
  image_url: string;
  trigger: string;
}

/** The words for a subject, read fresh. Null when there is nothing to say (the pod is gone or hidden). */
export async function messageFor(subject: Subject, settings: Pick<IClubWaSettings, 'announcement_template' | 'welcome_template'>, clubName: string): Promise<SubjectMessage | null> {
  if (subject.kind === 'WELCOME') {
    const people = await loadPeople(subject.events.flatMap((event) => (event.user_id ? [event.user_id] : [])));
    if (people.size === 0) return null;
    return { text: renderWelcome(clubName, [...people.values()].map((person) => toPerson(person)), settings.welcome_template), image_url: '', trigger: 'MEMBER_JOINED' };
  }
  if (!subject.pod_id) return null;
  if (subject.kind === 'CANCELLATION') {
    const pod = await loadCancelledPod(subject.pod_id);
    return pod ? { text: renderCancellation(pod), image_url: '', trigger: 'POD_CANCELLED' } : null;
  }
  const announcement = await loadPodAnnouncement(subject.pod_id);
  if (!announcement) return null;
  return { text: renderAnnouncement(announcement.data, settings.announcement_template), image_url: announcement.banner_url, trigger: 'POD_ANNOUNCEMENT' };
}

export const hashOf = (text: string): string => createHash('sha256').update(text).digest('hex');
