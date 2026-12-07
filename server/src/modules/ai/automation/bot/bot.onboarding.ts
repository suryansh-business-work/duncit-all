import { GraphQLError } from 'graphql';
import { onboardingEngine, assertChannelOn, isSurveyKind } from '@modules/survey/integration/onboardingEngine';
import { OnboardingChannelProofModel } from '@modules/survey/integration/onboardingIntegration.model';
import { logIntegration } from '@modules/survey/integration/onboardingLog';
import { renderVars } from '../automation.vars';
import { str } from '../automation.graph';
import type { StepContext, StepResult } from '../automation.types';
import { menuText, pickOption, splitWhatsappNumber, type MenuOption } from './bot.onboarding.menu';
import { ONBOARDING_ACTION_EXITS, isOnboardingAction, type OnboardingAction } from './bot.onboarding.actions';

export { ONBOARDING_ACTIONS, ONBOARDING_ACTION_EXITS, isOnboardingAction, type OnboardingAction } from './bot.onboarding.actions';

/**
 * The bot's onboarding step. Each action is preconfigured: it calls the
 * centralized onboarding engine (the same code the website books through) and
 * maps the answer into `{{onboarding.*}}` variables, so a flow never carries a
 * raw URL, a credential, or its own copy of the dates and times.
 *
 * The applicant is identified by the WhatsApp number the gateway delivered the
 * message from, and proves their email with the website's own email code. That
 * code's grant never enters the run's variables (the Agents portal shows them):
 * it is held server-side, bound to this run and this sender.
 */

/** Actions that change something — previewed, never run, in a test without delivery. */
const WRITES: ReadonlySet<OnboardingAction> = new Set<OnboardingAction>(['send_email_code', 'verify_email_code', 'book', 'reschedule', 'cancel']);
const PROOF_TTL_MS = 30 * 60_000;

type State = Record<string, unknown>;
interface ActionInput {
  ctx: StepContext;
  state: State;
  reply: string;
}
type ActionResult = { handle: string; detail: string; state?: State };

const text = (value: unknown): string => (typeof value === 'string' ? value.trim() : '');
const options = (value: unknown): MenuOption[] => (Array.isArray(value) ? (value as MenuOption[]) : []);
const errorText = (error: unknown): string => (error instanceof Error ? error.message : String(error));

function withMenu(state: State, key: string, list: MenuOption[]): State {
  return { ...state, [`${key}_options`]: list, [`${key}_menu`]: menuText(list) };
}

const listKinds = ({ state }: ActionInput): ActionResult => {
  const list = onboardingEngine.kinds().map((row) => ({ value: row.kind, label: row.label, aliases: [row.kind.replaceAll('_', ' ')] }));
  return { handle: 'next', detail: `${list.length} onboarding types`, state: withMenu(state, 'kinds', list) };
};

function pickFrom(key: string, assign: (state: State, picked: MenuOption) => State) {
  return ({ state, reply }: ActionInput): ActionResult => {
    const picked = pickOption(reply, options(state[`${key}_options`]));
    if (!picked) return { handle: 'invalid', detail: 'The reply matched no option', state: { ...state, error: 'Please reply with one of the numbers shown.' } };
    return { handle: 'ok', detail: `Picked ${picked.label}`, state: assign({ ...state, error: '' }, picked) };
  };
}

const LEVEL_FIELD: Record<string, string> = { SUPER: 'super_category_id', CATEGORY: 'category_id', SUB: 'sub_category_id' };

async function listCategories({ state }: ActionInput): Promise<ActionResult> {
  const parent = text(state.category_id) || text(state.super_category_id) || null;
  if (text(state.sub_category_id)) return { handle: 'none', detail: 'Every category level is picked', state };
  const rows = await onboardingEngine.categories(parent);
  if (rows.length === 0) return { handle: 'none', detail: 'No further category level', state };
  const list = rows.map((row) => ({ value: row.id, label: row.name, aliases: [row.slug, row.level] }));
  return { handle: 'ok', detail: `${rows.length} categories`, state: { ...withMenu(state, 'categories', list), category_level: rows[0].level } };
}

const pickCategory = pickFrom('categories', (state, picked) => ({
  ...state,
  [LEVEL_FIELD[text(state.category_level)] ?? 'super_category_id']: picked.value,
  category_name: picked.label,
}));

interface SurveyQuestion {
  qid: string;
  type: string;
  label: string;
  required: boolean;
  multi: boolean;
  options: string[];
}

function questionText(question: SurveyQuestion): string {
  const choices = question.type === 'MCQ' ? `\n${menuText(question.options.map((option) => ({ value: option, label: option })))}` : '';
  return `${question.label}${choices}`;
}

function answerFor(question: SurveyQuestion, reply: string): { qid: string; value: string | null; values: string[] } | null {
  if (question.type !== 'MCQ') return reply || !question.required ? { qid: question.qid, value: reply || null, values: [] } : null;
  const list = question.options.map((option) => ({ value: option, label: option }));
  const parts = question.multi ? reply.split(/[,\s]+/).filter(Boolean) : [reply];
  const picked = parts.map((part) => pickOption(part, list)).filter((row): row is MenuOption => row !== null);
  if (picked.length === 0 || picked.length !== parts.length) return question.required ? null : { qid: question.qid, value: null, values: [] };
  return question.multi ? { qid: question.qid, value: null, values: picked.map((row) => row.value) } : { qid: question.qid, value: picked[0].value, values: [] };
}

async function surveyStep({ state, reply }: ActionInput): Promise<ActionResult> {
  const survey = await onboardingEngine.survey(state.kind, {
    super_category_id: text(state.super_category_id) || null,
    category_id: text(state.category_id) || null,
    sub_category_id: text(state.sub_category_id) || null,
  });
  const questions = ((survey?.questions ?? []) as SurveyQuestion[]).filter((question) => question.type !== 'SECTION');
  const answers = Array.isArray(state.answers) ? [...(state.answers as unknown[])] : [];
  const index = Number(state.survey_index ?? -1);
  let next = state;
  if (index >= 0 && index < questions.length) {
    const answer = answerFor(questions[index], reply);
    if (!answer) return { handle: 'invalid', detail: `Answer ${index + 1} was not one of the options`, state: { ...state, error: 'Please answer with one of the options shown.' } };
    answers[index] = answer;
    next = { ...state, answers };
  }
  const upcoming = index + 1;
  if (upcoming >= questions.length) return { handle: 'done', detail: `${questions.length} questions answered`, state: { ...next, survey_id: survey?.id ?? '', survey_index: upcoming } };
  return { handle: 'ask', detail: `Question ${upcoming + 1} of ${questions.length}`, state: { ...next, survey_id: survey?.id ?? '', survey_index: upcoming, question: questionText(questions[upcoming]), error: '' } };
}

async function sendEmailCode({ state }: ActionInput): Promise<ActionResult> {
  await onboardingEngine.requestEmailCode({ name: text(state.name), email: text(state.email) }, 'WHATSAPP');
  return { handle: 'ok', detail: 'Email code sent', state: { ...state, email_code_sent: 'yes', error: '' } };
}

async function verifyEmailCode({ ctx, state, reply }: ActionInput): Promise<ActionResult> {
  const email = text(state.email);
  const proof = await onboardingEngine.verifyEmailCode({ email, code: reply.replaceAll(/\s/g, '') });
  await OnboardingChannelProofModel.updateOne(
    { run_id: String(ctx.run._id) },
    { $set: { phone: ctx.run.contact.phone, email, token: proof.token, expires_at: new Date(Date.now() + PROOF_TTL_MS) } },
    { upsert: true }
  );
  return { handle: 'ok', detail: 'Email verified', state: { ...state, email_verified: 'yes', has_account: proof.has_account ? 'yes' : 'no', error: '' } };
}

async function listDates({ state }: ActionInput): Promise<ActionResult> {
  const dates = await onboardingEngine.dates(state.kind);
  const list = dates.map((row) => ({ value: row.date, label: row.label, aliases: [row.date] }));
  return { handle: list.length ? 'ok' : 'none', detail: `${list.length} days with free slots`, state: withMenu(state, 'dates', list) };
}

async function pickDate(input: ActionInput): Promise<ActionResult> {
  const picked = pickFrom('dates', (state, row) => ({ ...state, date: row.value, date_label: row.label }))(input);
  if (picked.handle !== 'ok' || !picked.state) return picked;
  const slots = await onboardingEngine.slots(picked.state.kind, picked.state.date);
  const list = slots.map((slot) => ({ value: slot.start_at, label: slot.time }));
  if (list.length === 0) return { handle: 'invalid', detail: 'That day just filled up', state: { ...picked.state, error: 'That day is now full — please pick another date.' } };
  return { ...picked, state: withMenu(picked.state, 'slots', list) };
}

const pickSlot = pickFrom('slots', (state, row) => ({ ...state, requested_at: row.value, slot_label: `${text(state.date_label)} ${row.label}`.trim() }));

function statusFields(status: { request_no: string | null; status: string; kind: string; kind_label: string; slot_date: string; slot_time: string; meeting_link: string | null } | null): State {
  if (!status) return {};
  return {
    request_no: status.request_no ?? '',
    status: status.status,
    kind: status.kind,
    kind_label: status.kind_label,
    slot_date: status.slot_date,
    slot_time: status.slot_time,
    meeting_link: status.meeting_link ?? '',
  };
}

async function book({ ctx, state }: ActionInput): Promise<ActionResult> {
  const proof = await OnboardingChannelProofModel.findOne({ run_id: String(ctx.run._id), phone: ctx.run.contact.phone }).lean();
  if (!proof) return { handle: 'failed', detail: 'The email is not verified in this conversation', state: { ...state, error: 'Please verify your email first.' } };
  const booked = await onboardingEngine.book(
    {
      kind: state.kind,
      email_token: proof.token,
      name: text(state.name),
      ...splitWhatsappNumber(ctx.run.contact.phone),
      requested_at: text(state.requested_at),
      super_category_id: text(state.super_category_id) || null,
      category_id: text(state.category_id) || null,
      sub_category_id: text(state.sub_category_id) || null,
      survey_id: text(state.survey_id) || null,
      answers: Array.isArray(state.answers) ? state.answers : [],
    },
    'WHATSAPP'
  );
  await OnboardingChannelProofModel.deleteOne({ run_id: String(ctx.run._id) });
  return { handle: 'ok', detail: `Booked ${booked.status?.request_no ?? ''}`.trim(), state: { ...state, ...statusFields(booked.status), booked_as: booked.booked_as, error: '' } };
}

async function status({ ctx, state }: ActionInput): Promise<ActionResult> {
  const rows = await onboardingEngine.statusByPhone(ctx.run.contact.phone);
  const current = rows.find((row) => row.status === 'REQUESTED' || row.status === 'SCHEDULED') ?? rows[0] ?? null;
  if (!current) return { handle: 'none', detail: 'No onboarding application on this number', state: { ...state, has_meeting: 'no' } };
  return { handle: 'found', detail: `${current.request_no ?? ''} is ${current.status}`, state: { ...state, ...statusFields(current), has_meeting: 'yes' } };
}

async function reschedule({ ctx, state, reply }: ActionInput): Promise<ActionResult> {
  const moved = await onboardingEngine.reschedule({ whatsappPhone: ctx.run.contact.phone }, state.kind, text(state.requested_at), text(state.reason) || reply);
  return { handle: 'ok', detail: `Moved to ${moved?.slot_date ?? ''} ${moved?.slot_time ?? ''}`.trim(), state: { ...state, ...statusFields(moved), error: '' } };
}

async function cancel({ ctx, state, reply }: ActionInput): Promise<ActionResult> {
  const cancelled = await onboardingEngine.cancel({ whatsappPhone: ctx.run.contact.phone }, state.kind, text(state.reason) || reply);
  return { handle: 'ok', detail: `Cancelled ${cancelled?.request_no ?? ''}`.trim(), state: { ...state, ...statusFields(cancelled), error: '' } };
}

const RUNNERS: Record<OnboardingAction, (input: ActionInput) => ActionResult | Promise<ActionResult>> = {
  list_kinds: listKinds,
  pick_kind: pickFrom('kinds', (state, picked) => ({ ...state, kind: picked.value, kind_label: picked.label })),
  list_categories: listCategories,
  pick_category: pickCategory,
  survey_step: surveyStep,
  send_email_code: sendEmailCode,
  verify_email_code: verifyEmailCode,
  list_dates: listDates,
  pick_date: pickDate,
  pick_slot: pickSlot,
  book,
  status,
  reschedule,
  cancel,
};

/** The exit an action takes when the engine refuses: a person can fix it and try again. */
const failureExit = (action: OnboardingAction): string => {
  const exits = ONBOARDING_ACTION_EXITS[action];
  return exits.find((exit) => exit === 'failed' || exit === 'invalid' || exit === 'none') ?? exits[0];
};

const needsKind: ReadonlySet<OnboardingAction> = new Set<OnboardingAction>(['list_categories', 'survey_step', 'list_dates', 'pick_date', 'book', 'reschedule', 'cancel']);

export async function onboardingActionStep(ctx: StepContext): Promise<StepResult> {
  const action = str(ctx.node.data.action);
  if (!isOnboardingAction(action)) return { handle: 'next', status: 'FAILED', detail: `Unknown onboarding action "${action}"` };
  const state: State = { ...((ctx.vars.onboarding as State | undefined) ?? {}) };
  const reply = renderVars(str(ctx.node.data.input) || '{{message.text}}', ctx.vars).trim();
  if (WRITES.has(action) && !ctx.live) {
    return { handle: ONBOARDING_ACTION_EXITS[action][0], status: 'OK', detail: `Would run "${action}" (test — nothing sent or booked)` };
  }
  const started = Date.now();
  try {
    await assertChannelOn('OPENWA');
    if (needsKind.has(action) && !isSurveyKind(state.kind)) throw new GraphQLError('Pick the onboarding type first');
    const result = await RUNNERS[action]({ ctx, state, reply });
    await logAction(ctx, action, 'SUCCESS', started, result.detail, '');
    return { handle: result.handle, status: 'OK', detail: result.detail, vars: { ...ctx.vars, onboarding: result.state ?? state } };
  } catch (error) {
    const message = errorText(error);
    await logAction(ctx, action, 'FAILED', started, '', message);
    return { handle: failureExit(action), status: 'OK', detail: message, vars: { ...ctx.vars, onboarding: { ...state, error: message } } };
  }
}

async function logAction(ctx: StepContext, action: OnboardingAction, outcome: 'SUCCESS' | 'FAILED', started: number, detail: string, error: string) {
  await logIntegration({
    kind: 'BOT_SESSION',
    status: outcome,
    source: 'WHATSAPP',
    integration: 'OPENWA',
    event_type: `bot.${action}`,
    correlation_id: String(ctx.run._id),
    duration_ms: Date.now() - started,
    error,
    summary: `${ctx.run.flow_name}: ${detail || action}`,
    request: { action, phone: ctx.run.contact.phone },
  });
}
