import type { MockedResponse } from '@apollo/client/testing';
import {
  ACCEPT_HEALTH_APPEAL,
  DENY_HEALTH_APPEAL,
  type HealthAppeal,
} from '../../src/graphql/healthAppeals';

/**
 * Account Health Appeals mocks: one row of the Legal queue in the
 * `HealthAppealFields` projection, and the accept / deny mutations.
 */
export type HealthAppealMock = HealthAppeal & { __typename: 'HealthAppeal' };

export const makeHealthAppeal = (over: Partial<HealthAppealMock> = {}): HealthAppealMock => ({
  __typename: 'HealthAppeal',
  id: 'apl-1',
  appeal_no: 'APL-000123',
  subject_type: 'USER',
  subject_label: 'Asha Rao',
  appellant_name: 'Asha Rao',
  delta: -10,
  remark: 'Cancelled a pod within 2 hours',
  reason: 'WONT_HAPPEN_AGAIN',
  message: 'My flight was delayed; I told the host first.',
  status: 'PENDING',
  decision_note: '',
  decided_by_name: '',
  decided_at: null,
  created_at: '2026-03-04T09:30:00.000Z',
  ...over,
});

type Verdict = 'ACCEPT' | 'DENY';

const DOCUMENT: Record<Verdict, typeof ACCEPT_HEALTH_APPEAL> = {
  ACCEPT: ACCEPT_HEALTH_APPEAL,
  DENY: DENY_HEALTH_APPEAL,
};
const FIELD: Record<Verdict, string> = { ACCEPT: 'acceptHealthAppeal', DENY: 'denyHealthAppeal' };
const STATUS: Record<Verdict, HealthAppeal['status']> = { ACCEPT: 'ACCEPTED', DENY: 'DENIED' };

/** The verdict applied for exactly these variables — a wrong id or note will not match. */
export const decideHealthAppealMock = (
  verdict: Verdict,
  variables: { id: string; note: string },
): MockedResponse => ({
  request: { query: DOCUMENT[verdict], variables },
  result: {
    data: {
      [FIELD[verdict]]: makeHealthAppeal({ id: variables.id, status: STATUS[verdict], decision_note: variables.note }),
    },
  },
});

export const decideHealthAppealErrorMock = (verdict: Verdict, message: string): MockedResponse => ({
  request: { query: DOCUMENT[verdict], variables: () => true },
  result: { errors: [{ message }] },
});
