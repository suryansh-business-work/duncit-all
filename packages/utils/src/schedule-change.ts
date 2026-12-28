/**
 * A pod's time or venue moved after the guest paid: they may keep the spot or
 * give it up for a full refund, until the pod starts. mWeb and the app read and
 * answer it with the same documents, and word it with `scheduleChangeCopy`
 * from @duncit/i18n.
 */
export interface PodScheduleChange {
  id: string;
  pod_id: string;
  previous_date_time: string | null;
  /** Blank for an online pod. */
  previous_venue_name: string;
  new_date_time: string;
  new_venue_name: string;
  /** Null until the guest answers. */
  decision: 'ACCEPTED' | 'CANCELLED' | null;
  /** Before an answer: what giving the spot up pays back. After: what was paid back. */
  refund_amount: number;
  currency_symbol: string;
}

const FIELDS = `
  id
  pod_id
  previous_date_time
  previous_venue_name
  new_date_time
  new_venue_name
  decision
  refund_amount
  currency_symbol
`;

/** The caller's open choice on a pod. Null when there is none to make. */
export const MY_SCHEDULE_CHANGE_SDL = `
  query MyPodScheduleChange($podId: ID!) {
    myPodScheduleChange(pod_doc_id: $podId) {${FIELDS}}
  }
`;

/** Keep the spot (`accept`), or give it up for the refund that was shown. */
export const ANSWER_SCHEDULE_CHANGE_SDL = `
  mutation AnswerPodScheduleChange($podId: ID!, $changeId: ID!, $accept: Boolean!) {
    answerPodScheduleChange(pod_doc_id: $podId, change_id: $changeId, accept: $accept) {${FIELDS}}
  }
`;
