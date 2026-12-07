/**
 * The onboarding step's actions and the exits each one offers. Kept apart from
 * the executor so the graph check (and the builder options) read the contract
 * without loading the onboarding engine.
 */

export const ONBOARDING_ACTIONS = [
  'list_kinds',
  'pick_kind',
  'list_categories',
  'pick_category',
  'survey_step',
  'send_email_code',
  'verify_email_code',
  'list_dates',
  'pick_date',
  'pick_slot',
  'book',
  'status',
  'reschedule',
  'cancel',
] as const;
export type OnboardingAction = (typeof ONBOARDING_ACTIONS)[number];

/** The exits each action offers — what the builder draws and the graph check accepts. */
export const ONBOARDING_ACTION_EXITS: Record<OnboardingAction, readonly string[]> = {
  list_kinds: ['next'],
  pick_kind: ['ok', 'invalid'],
  list_categories: ['ok', 'none'],
  pick_category: ['ok', 'invalid'],
  survey_step: ['ask', 'done', 'invalid'],
  send_email_code: ['ok', 'invalid'],
  verify_email_code: ['ok', 'invalid'],
  list_dates: ['ok', 'none'],
  pick_date: ['ok', 'invalid'],
  pick_slot: ['ok', 'invalid'],
  book: ['ok', 'failed'],
  status: ['found', 'none'],
  reschedule: ['ok', 'failed'],
  cancel: ['ok', 'failed'],
};

const ACTION_SET: ReadonlySet<string> = new Set(ONBOARDING_ACTIONS);
export const isOnboardingAction = (value: string): value is OnboardingAction => ACTION_SET.has(value);

/**
 * The automatic variable mapping the builder shows for each action: which
 * `{{onboarding.*}}` values it reads (besides the reply) and which it writes.
 * A flow uses these names in its messages; nobody types an API field by hand.
 */
export const ONBOARDING_ACTION_IO: Record<OnboardingAction, { reads: readonly string[]; writes: readonly string[] }> = {
  list_kinds: { reads: [], writes: ['onboarding.kinds_menu'] },
  pick_kind: { reads: ['message.text'], writes: ['onboarding.kind', 'onboarding.kind_label', 'onboarding.error'] },
  list_categories: { reads: ['onboarding.kind'], writes: ['onboarding.categories_menu', 'onboarding.category_level'] },
  pick_category: { reads: ['message.text'], writes: ['onboarding.super_category_id', 'onboarding.category_id', 'onboarding.sub_category_id', 'onboarding.category_name'] },
  survey_step: { reads: ['onboarding.kind', 'message.text'], writes: ['onboarding.question', 'onboarding.survey_index', 'onboarding.error'] },
  send_email_code: { reads: ['onboarding.name', 'onboarding.email'], writes: ['onboarding.email_code_sent', 'onboarding.error'] },
  verify_email_code: { reads: ['onboarding.email', 'message.text'], writes: ['onboarding.email_verified', 'onboarding.has_account', 'onboarding.error'] },
  list_dates: { reads: ['onboarding.kind'], writes: ['onboarding.dates_menu'] },
  pick_date: { reads: ['message.text'], writes: ['onboarding.date', 'onboarding.date_label', 'onboarding.slots_menu', 'onboarding.error'] },
  pick_slot: { reads: ['message.text'], writes: ['onboarding.requested_at', 'onboarding.slot_label', 'onboarding.error'] },
  book: {
    reads: ['onboarding.kind', 'onboarding.name', 'onboarding.requested_at', 'contact.phone'],
    writes: ['onboarding.request_no', 'onboarding.status', 'onboarding.slot_date', 'onboarding.slot_time', 'onboarding.error'],
  },
  status: { reads: ['contact.phone'], writes: ['onboarding.has_meeting', 'onboarding.request_no', 'onboarding.status', 'onboarding.slot_date', 'onboarding.slot_time', 'onboarding.meeting_link'] },
  reschedule: { reads: ['onboarding.kind', 'onboarding.requested_at', 'onboarding.reason', 'contact.phone'], writes: ['onboarding.request_no', 'onboarding.slot_date', 'onboarding.slot_time', 'onboarding.error'] },
  cancel: { reads: ['onboarding.kind', 'onboarding.reason', 'contact.phone'], writes: ['onboarding.request_no', 'onboarding.status', 'onboarding.error'] },
};

/** The builder's list: every action with its exits and variable mapping. */
export const onboardingActionOptions = () =>
  ONBOARDING_ACTIONS.map((action) => ({
    action,
    exits: [...ONBOARDING_ACTION_EXITS[action]],
    reads: [...ONBOARDING_ACTION_IO[action].reads],
    writes: [...ONBOARDING_ACTION_IO[action].writes],
  }));
