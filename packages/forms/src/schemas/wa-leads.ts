import { z } from 'zod';

import type { Translate } from './translate';

/**
 * CRM › WhatsApp leads: the forms of the message composer, bulk sends, sending limits, lists, the
 * lead itself, adding contacts to leads and AI drafts. The server repeats every rule. Shared by the
 * CRM portal and the Duncit CRM app, so both refuse the same values with the same sentence.
 */
export const WA_FORM_LIMITS = {
  text: 4_096,
  caption: 1_024,
  broadcastName: 120,
  listName: 80,
  listDescription: 300,
  field: 120,
  notes: 5_000,
  reason: 300,
  tags: 30,
  tag: 40,
  goal: 800,
  filterPrompt: 500,
  note: 500,
  keywords: 30,
  keyword: 40,
  footer: 200,
} as const;

/** Ceilings of the sending limits; no setting can pass them. */
export const WA_SAFETY_CAPS = {
  daily: 500,
  hourly: 60,
  minGap: 20,
  maxGap: 3_600,
  cooldown: 90,
  failures: 20,
} as const;

export const WA_SEND_KINDS = ['TEXT', 'IMAGE', 'VIDEO', 'AUDIO', 'DOCUMENT'] as const;
export const WA_LEAD_STAGES = ['NEW', 'CONTACTED', 'REPLIED', 'INTERESTED', 'CONVERTED', 'NOT_INTERESTED'] as const;

const tagsField = (t: Translate) =>
  z
    .array(z.string().trim().min(1).max(WA_FORM_LIMITS.tag, t('crmWa.form.tagTooLong')))
    .max(WA_FORM_LIMITS.tags, t('crmWa.form.tooManyTags'));

const shortField = (t: Translate) => z.string().trim().max(WA_FORM_LIMITS.field, t('crmWa.form.tooLong'));

/** A message: text alone, or one uploaded file with an optional caption. */
const messageShape = (t: Translate) => ({
  kind: z.enum(WA_SEND_KINDS),
  text: z.string().trim(),
  media_url: z.string().trim(),
  file_name: z.string().trim().max(255),
  mime_type: z.string().trim().max(100),
});

interface MessageValues {
  kind: (typeof WA_SEND_KINDS)[number];
  text: string;
  media_url: string;
}

function checkMessage(values: MessageValues, ctx: z.RefinementCtx, t: Translate): void {
  const issue = (path: 'text' | 'media_url', message: string) => ctx.addIssue({ code: 'custom', path: [path], message });
  if (values.kind === 'TEXT') {
    if (!values.text) issue('text', t('crmWa.form.messageRequired'));
    if (values.text.length > WA_FORM_LIMITS.text) issue('text', t('crmWa.form.messageTooLong'));
    return;
  }
  if (!values.media_url) issue('media_url', t('crmWa.form.fileRequired'));
  if (values.text.length > WA_FORM_LIMITS.caption) issue('text', t('crmWa.form.captionTooLong'));
}

export const makeWaMessageSchema = (t: Translate) =>
  z.object(messageShape(t)).superRefine((values, ctx) => checkMessage(values, ctx, t));
export type WaMessageValues = z.infer<ReturnType<typeof makeWaMessageSchema>>;
export const waMessageDefaults: WaMessageValues = { kind: 'TEXT', text: '', media_url: '', file_name: '', mime_type: '' };

export const makeWaBroadcastSchema = (t: Translate) =>
  z
    .object({
      name: z.string().trim().min(1, t('crmWa.form.nameRequired')).max(WA_FORM_LIMITS.broadcastName, t('crmWa.form.tooLong')),
      ...messageShape(t),
    })
    .superRefine((values, ctx) => checkMessage(values, ctx, t));
export type WaBroadcastValues = z.infer<ReturnType<typeof makeWaBroadcastSchema>>;
export const waBroadcastDefaults: WaBroadcastValues = { name: '', ...waMessageDefaults };

const whole = (t: Translate, min: number, max: number) =>
  z
    .number({ error: t('crmWa.form.numberRequired') })
    .int(t('crmWa.form.numberRequired'))
    .min(min, t('crmWa.form.between', { vars: { min, max } }))
    .max(max, t('crmWa.form.between', { vars: { min, max } }));

/** Minute-precise 24-hour time, e.g. 09:00. */
const time = (t: Translate) => z.iso.time({ precision: -1, error: t('crmWa.form.timeInvalid') });

export const makeWaSafetySchema = (t: Translate) =>
  z
    .object({
      daily_limit: whole(t, 1, WA_SAFETY_CAPS.daily),
      hourly_limit: whole(t, 1, WA_SAFETY_CAPS.hourly),
      new_contacts_daily_limit: whole(t, 0, WA_SAFETY_CAPS.daily),
      min_gap_seconds: whole(t, WA_SAFETY_CAPS.minGap, WA_SAFETY_CAPS.maxGap),
      max_gap_seconds: whole(t, WA_SAFETY_CAPS.minGap, WA_SAFETY_CAPS.maxGap),
      send_from: time(t),
      send_until: time(t),
      cooldown_days: whole(t, 0, WA_SAFETY_CAPS.cooldown),
      max_consecutive_failures: whole(t, 1, WA_SAFETY_CAPS.failures),
      check_numbers: z.boolean(),
      opt_out_keywords: z
        .array(z.string().trim().min(1).max(WA_FORM_LIMITS.keyword, t('crmWa.form.tooLong')))
        .min(1, t('crmWa.form.keywordRequired'))
        .max(WA_FORM_LIMITS.keywords, t('crmWa.form.tooManyKeywords')),
      opt_out_footer: z.string().trim().max(WA_FORM_LIMITS.footer, t('crmWa.form.tooLong')),
      auto_pause: z.boolean(),
      sync_messages: z.boolean(),
    })
    .superRefine((v, ctx) => {
      const issue = (path: string, message: string) => ctx.addIssue({ code: 'custom', path: [path], message });
      if (v.max_gap_seconds < v.min_gap_seconds) issue('max_gap_seconds', t('crmWa.form.gapOrder'));
      if (v.send_from >= v.send_until) issue('send_until', t('crmWa.form.hoursOrder'));
      if (v.new_contacts_daily_limit > v.daily_limit) issue('new_contacts_daily_limit', t('crmWa.form.newOverDaily'));
    });
export type WaSafetyValues = z.infer<ReturnType<typeof makeWaSafetySchema>>;

export const makeWaLeadListSchema = (t: Translate) =>
  z.object({
    name: z.string().trim().min(1, t('crmWa.form.nameRequired')).max(WA_FORM_LIMITS.listName, t('crmWa.form.tooLong')),
    description: z.string().trim().max(WA_FORM_LIMITS.listDescription, t('crmWa.form.tooLong')),
  });
export type WaLeadListValues = z.infer<ReturnType<typeof makeWaLeadListSchema>>;
export const waLeadListDefaults: WaLeadListValues = { name: '', description: '' };

export const makeWaLeadEditSchema = (t: Translate) =>
  z.object({
    name: shortField(t),
    city: shortField(t),
    area: shortField(t),
    state: shortField(t),
    user_type: shortField(t),
    language: shortField(t),
    stage: z.enum(WA_LEAD_STAGES),
    tags: tagsField(t),
    list_ids: z.array(z.string()),
    notes: z.string().trim().max(WA_FORM_LIMITS.notes, t('crmWa.form.tooLong')),
    do_not_campaign: z.boolean(),
    do_not_campaign_reason: z.string().trim().max(WA_FORM_LIMITS.reason, t('crmWa.form.tooLong')),
  });
export type WaLeadEditValues = z.infer<ReturnType<typeof makeWaLeadEditSchema>>;

/** The parts of a lead its edit form reads. */
export interface WaEditableLead {
  name: string;
  city?: string | null;
  area?: string | null;
  state?: string | null;
  user_type?: string | null;
  language?: string | null;
  stage: string;
  tags: readonly string[];
  list_ids: readonly string[];
  notes?: string | null;
  do_not_campaign: boolean;
  do_not_campaign_reason?: string | null;
}

/** The lead as the edit form shows it. */
export const toWaLeadEditValues = (lead: WaEditableLead): WaLeadEditValues => ({
  name: lead.name,
  city: lead.city ?? '',
  area: lead.area ?? '',
  state: lead.state ?? '',
  user_type: lead.user_type ?? '',
  language: lead.language ?? '',
  stage: WA_LEAD_STAGES.find((stage) => stage === lead.stage) ?? 'NEW',
  tags: [...lead.tags],
  list_ids: [...lead.list_ids],
  notes: lead.notes ?? '',
  do_not_campaign: lead.do_not_campaign,
  do_not_campaign_reason: lead.do_not_campaign_reason ?? '',
});

/**
 * What one save sends. The campaign flag goes only when it changed, because saving it records who set
 * it and when; lists go only when they could be read, so a failed read never empties them.
 */
export function toWaLeadEditInput(
  values: WaLeadEditValues,
  lead: Pick<WaEditableLead, 'do_not_campaign' | 'do_not_campaign_reason'>,
  knownLists: readonly string[] | null,
) {
  const { do_not_campaign, do_not_campaign_reason, list_ids, ...rest } = values;
  const flagChanged =
    do_not_campaign !== lead.do_not_campaign || (do_not_campaign && do_not_campaign_reason !== (lead.do_not_campaign_reason ?? ''));
  return {
    ...rest,
    ...(knownLists ? { list_ids: list_ids.filter((id) => knownLists.includes(id)) } : {}),
    ...(flagChanged ? { do_not_campaign, do_not_campaign_reason } : {}),
  };
}

/** Tags and a list given to contacts as they become leads; both optional. */
export const makeWaAddLeadsSchema = (t: Translate) => z.object({ tags: tagsField(t), list_id: z.string() });
export type WaAddLeadsValues = z.infer<ReturnType<typeof makeWaAddLeadsSchema>>;
export const waAddLeadsDefaults: WaAddLeadsValues = { tags: [], list_id: '' };

/** Changes to many leads; at least one must be chosen. An empty text field changes nothing. */
export const makeWaBulkEditSchema = (t: Translate) =>
  z
    .object({
      add_tags: tagsField(t),
      remove_tags: tagsField(t),
      add_list_ids: z.array(z.string()),
      remove_list_ids: z.array(z.string()),
      stage: z.union([z.enum(WA_LEAD_STAGES), z.literal('')]),
      city: shortField(t),
      area: shortField(t),
      state: shortField(t),
      user_type: shortField(t),
      campaign: z.enum(['', 'EXCLUDE', 'INCLUDE']),
      do_not_campaign_reason: z.string().trim().max(WA_FORM_LIMITS.reason, t('crmWa.form.tooLong')),
    })
    .refine((v) => Object.entries(v).some(([key, value]) => key !== 'do_not_campaign_reason' && value.length > 0), {
      path: ['add_tags'],
      message: t('crmWa.form.nothingChosen'),
    });
export type WaBulkEditValues = z.infer<ReturnType<typeof makeWaBulkEditSchema>>;
export const waBulkEditDefaults: WaBulkEditValues = {
  add_tags: [],
  remove_tags: [],
  add_list_ids: [],
  remove_list_ids: [],
  stage: '',
  city: '',
  area: '',
  state: '',
  user_type: '',
  campaign: '',
  do_not_campaign_reason: '',
};

/** The bulk form's values as the server's input, with only what was chosen. */
export function toWaBulkUpdate(values: WaBulkEditValues) {
  const text = (['city', 'area', 'state', 'user_type'] as const).filter((key) => values[key] !== '').map((key) => [key, values[key]]);
  const lists = (['add_tags', 'remove_tags', 'add_list_ids', 'remove_list_ids'] as const)
    .filter((key) => values[key].length > 0)
    .map((key) => [key, values[key]]);
  return {
    ...Object.fromEntries([...text, ...lists]),
    ...(values.stage ? { stage: values.stage } : {}),
    ...(values.campaign
      ? { do_not_campaign: values.campaign === 'EXCLUDE', do_not_campaign_reason: values.do_not_campaign_reason }
      : {}),
  };
}

export const makeWaAiMessageSchema = (t: Translate) =>
  z.object({
    goal: z.string().trim().min(1, t('crmWa.form.goalRequired')).max(WA_FORM_LIMITS.goal, t('crmWa.form.tooLong')),
    tone: shortField(t),
    language: shortField(t),
  });
export type WaAiMessageValues = z.infer<ReturnType<typeof makeWaAiMessageSchema>>;
export const waAiMessageDefaults: WaAiMessageValues = { goal: '', tone: 'friendly', language: 'English' };

export const makeWaAiFilterSchema = (t: Translate) =>
  z.object({
    prompt: z.string().trim().min(1, t('crmWa.form.promptRequired')).max(WA_FORM_LIMITS.filterPrompt, t('crmWa.form.tooLong')),
  });
export type WaAiFilterValues = z.infer<ReturnType<typeof makeWaAiFilterSchema>>;

export const makeWaResolveLogSchema = (t: Translate) =>
  z.object({ note: z.string().trim().max(WA_FORM_LIMITS.note, t('crmWa.form.tooLong')) });
export type WaResolveLogValues = z.infer<ReturnType<typeof makeWaResolveLogSchema>>;

/** A row number typed into a text field. */
const rowNumber = (t: Translate) =>
  z
    .string()
    .trim()
    .refine((value) => Number.isInteger(Number(value)) && Number(value) >= 1, t('crmWaLeads.rows.whole'));

/** "Select rows From to To" over a view of `total` rows. */
export const makeWaRowRangeSchema = (t: Translate, total: number) =>
  z.object({ from: rowNumber(t), to: rowNumber(t) }).superRefine((values, ctx) => {
    const issue = (path: 'from' | 'to', message: string) => ctx.addIssue({ code: 'custom', path: [path], message });
    const from = Number(values.from);
    const to = Number(values.to);
    if (from > total) issue('from', t('crmWaLeads.rows.past', { vars: { last: total } }));
    if (to > total) issue('to', t('crmWaLeads.rows.past', { vars: { last: total } }));
    else if (to < from) issue('to', t('crmWaLeads.rows.order'));
  });
export type WaRowRangeValues = z.infer<ReturnType<typeof makeWaRowRangeSchema>>;
export const waRowRangeDefaults: WaRowRangeValues = { from: '', to: '' };
export const toWaRowRange = (values: WaRowRangeValues) => ({ from: Number(values.from), to: Number(values.to) });
