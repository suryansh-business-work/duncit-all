import { Types } from 'mongoose';
import { groupSubjects, hashOf } from '../../clubWa.subjects';
import type { IClubWaEvent } from '../../clubWa.model';

const pod = new Types.ObjectId();
const event = (trigger: string, minute: number, podId: Types.ObjectId | null = pod) =>
  ({ _id: new Types.ObjectId(), trigger, pod_id: podId, created_at: new Date(Date.UTC(2026, 11, 2, 10, minute)) }) as unknown as IClubWaEvent;

describe('groupSubjects', () => {
  it('makes one welcome, one announcement per pod and one cancellation, oldest first', () => {
    const other = new Types.ObjectId();
    const { subjects, orphans } = groupSubjects([event('PAID_BOOKING_CONFIRMED', 3, other), event('MEMBER_JOINED', 2), event('FREE_BOOKING_CONFIRMED', 1), event('ATTENDEE_BACKOUT', 4)]);
    expect(subjects.map((subject) => [subject.key, subject.events.length])).toEqual([
      [`pod:${String(pod)}`, 2],
      ['welcome', 1],
      [`pod:${String(other)}`, 1],
    ]);
    expect(orphans).toEqual([]);
  });

  it('sets aside what can make no message: a pod happening without a pod, and the list of a cancelled pod', () => {
    const lonely = event('POD_SOLD_OUT', 1, null);
    const listed = event('FREE_BOOKING_CONFIRMED', 2);
    const { subjects, orphans } = groupSubjects([lonely, listed, event('POD_CANCELLED', 3)]);
    expect(subjects.map((subject) => subject.kind)).toEqual(['CANCELLATION']);
    expect(orphans).toEqual([lonely, listed]);
  });

  it('hashes the same words the same way', () => {
    expect(hashOf('a')).toBe(hashOf('a'));
    expect(hashOf('a')).not.toBe(hashOf('b'));
  });
});
