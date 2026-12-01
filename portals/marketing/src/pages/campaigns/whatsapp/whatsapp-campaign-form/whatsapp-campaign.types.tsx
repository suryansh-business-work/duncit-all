import type { FieldPath } from 'react-hook-form';
import { z } from 'zod';
import { PUBLIC_URL_PATTERN } from '@duncit/forms';
import type { T } from '../../labels';
import { audienceSchema, fromChoice, isKept, NO_AUDIENCE, toAudienceInput, type AudienceValue } from '../../wizard/audience/audience';
import { asCopy, detailsShape, NOW, scheduleProblem, scheduleShape } from '../../wizard/schema';
import type { CampaignFormValues } from '../../wizard/useCampaignForm';
import { emptyTemplateFields, refineTemplateFields, templateFieldsShape, toMediaInput, type TemplateFieldValues } from '../communications';
import type { MessageRules } from '../message/useAisensy';
import { unknownIn } from '../message/variables';
import type { WhatsappCampaignButton, WhatsappCampaignContent, WhatsappCampaignInput, WhatsappCampaignSource, WhatsappMessageInput } from '../queries';

/** The limits the server holds a message to. */
export const VALUE_MAX = 1024;
export const LINK_MAX = 2048;
const FILENAME_MAX = 255;
export const REPEAT_MAX = 90;

export interface WhatsappCampaignValues extends CampaignFormValues, Omit<TemplateFieldValues, 'buttons'> {
  /** The AiSensy campaign whose template is sent. */
  wa_campaign_name: string;
  /** What fills the links of the template's buttons: a page for one of ours, a value for any other. */
  buttons: WhatsappCampaignButton[];
  /** Days between runs, as they are typed. */
  repeat_every_days: string;
  /** People with no name on record get it too. */
  include_unnamed: boolean;
}

const tooLong = (t: T, max: number): string => t('marketing.campaigns.whatsapp.tooLong', { vars: { max } });

const pageUrl = z.url();
/** A page a button can open, by the same check the server makes. */
const isPage = (value: string): boolean => PUBLIC_URL_PATTERN.test(value) && pageUrl.safeParse(value).success;

/** Why a value cannot be sent as it is typed. That it is empty is said of it already. */
function valueProblem(t: T, value: string, { known }: MessageRules): string | null {
  const unknown = unknownIn(value, known);
  if (unknown) return t('marketing.campaigns.whatsapp.unknownVariable', { vars: { name: unknown } });
  return value.length > VALUE_MAX ? tooLong(t, VALUE_MAX) : null;
}

/** Why a button cannot be sent with what its box holds. */
function buttonProblem(t: T, typed: string, page: boolean): string | null {
  if (!typed) return page ? t('marketing.campaigns.whatsapp.pageRequired') : t('marketingWhatsapp.errorButtonValue');
  if (typed.length > LINK_MAX) return tooLong(t, LINK_MAX);
  return page && !isPage(typed) ? t('marketing.campaigns.whatsapp.pageInvalid') : null;
}

/** Whether a button is filled with a page: one of ours is and, while nobody can say, one that holds a page. */
export const takesPage = (ours: boolean | null, url: string | undefined): boolean => ours ?? Boolean(url);

/** Only a saved list can be sent to again; for anybody else the box is not there to be wrong. */
function repeatProblem(t: T, { audience, repeat_every_days: days }: Pick<WhatsappCampaignValues, 'audience' | 'repeat_every_days'>): string | null {
  const every = Number(days);
  const fits = Number.isInteger(every) && every >= 0 && every <= REPEAT_MAX;
  return audience.kind !== 'LIST' || fits ? null : t('marketing.whatsappCampaigns.repeatEveryDaysInvalid');
}

/** A message that can be sent. A draft is held to less: its name, who it is for, and that what is typed is right. */
export const whatsappCampaignSchema = (t: T, rules: MessageRules) =>
  z
    .object({
      audience: audienceSchema(t),
      ...detailsShape(t),
      wa_campaign_name: z.string().min(1, t('marketing.campaigns.whatsapp.pickRequired')),
      ...templateFieldsShape(t),
      media_url: z.string().trim().max(LINK_MAX, tooLong(t, LINK_MAX)),
      media_filename: z.string().trim().max(FILENAME_MAX, tooLong(t, FILENAME_MAX)),
      buttons: z.array(z.object({ index: z.number().int(), value: z.string().trim(), url: z.string().trim() })),
      repeat_every_days: z.string().trim(),
      include_unnamed: z.boolean(),
      ...scheduleShape(),
    })
    .superRefine((values, context) => {
      const say = (path: (string | number)[], message: string | null) => {
        if (message) context.addIssue({ code: 'custom', path, message });
      };
      refineTemplateFields(values, context, t);
      say(['wa_campaign_name'], rules.campaignProblem(values.wa_campaign_name));
      for (const [row, { value }] of values.template_params.entries()) say(['template_params', row, 'value'], valueProblem(t, value, rules));
      for (const [row, button] of values.buttons.entries()) {
        const page = takesPage(rules.isOurs(values.wa_campaign_name, button.index), button.url);
        const box = page ? 'url' : 'value';
        say(['buttons', row, box], buttonProblem(t, button[box], page));
      }
      say(['repeat_every_days'], repeatProblem(t, values));
      say(['at'], scheduleProblem(t, values, Date.now()));
    });

/** What a draft is held to of its message: whatever is typed of it must be right, and the rest can wait. */
export function typedFields({ template_params, buttons, media_url }: WhatsappCampaignValues): FieldPath<WhatsappCampaignValues>[] {
  const values = template_params.flatMap(({ value }, row): FieldPath<WhatsappCampaignValues>[] => (value.trim() ? [`template_params.${row}.value`] : []));
  const links = buttons.flatMap(({ value, url }, row): FieldPath<WhatsappCampaignValues>[] => [
    ...(value.trim() ? [`buttons.${row}.value` as const] : []),
    ...(url.trim() ? [`buttons.${row}.url` as const] : []),
  ]);
  return [...values, ...links, ...(media_url.trim() ? ['media_url' as const] : []), 'repeat_every_days'];
}

export const blankWhatsappCampaign = (): WhatsappCampaignValues => ({
  ...NOW,
  name: '',
  description: '',
  audience: NO_AUDIENCE,
  wa_campaign_name: '',
  ...emptyTemplateFields(),
  buttons: [],
  repeat_every_days: '',
  include_unnamed: false,
});

/** Who a stored campaign is for. One saved for people or for numbers keeps them, though no picker here could name them. */
function audienceOf({ audience, people, numbers }: WhatsappCampaignContent): AudienceValue {
  const value = fromChoice(audience);
  if (!isKept(audience.kind)) return value;
  // Written out: the answer's own __typename is not for the input.
  return { ...value, kind: audience.kind, people, numbers: numbers.map(({ name, extension, number }) => ({ name, extension, number })) };
}

/** A stored campaign, as the form opens it. */
export function fromWhatsappCampaign(_t: T, { campaign, whatsapp }: WhatsappCampaignSource): WhatsappCampaignValues {
  const blank = { ...blankWhatsappCampaign(), name: campaign.name, description: campaign.description };
  if (!whatsapp) return blank;
  return {
    ...blank,
    audience: audienceOf(whatsapp),
    wa_campaign_name: whatsapp.wa_campaign_name,
    template_params: whatsapp.template_params.map((value) => ({ value })),
    media_url: whatsapp.media?.url ?? '',
    media_filename: whatsapp.media?.filename ?? '',
    buttons: whatsapp.buttons.map(({ index, value, url }) => ({ index, value, url })),
    repeat_every_days: whatsapp.repeat_every_days > 0 ? String(whatsapp.repeat_every_days) : '',
    include_unnamed: whatsapp.include_unnamed,
    ignore_quiet: whatsapp.ignore_quiet,
    ...(campaign.scheduled_at ? { when: 'LATER' as const, at: campaign.scheduled_at } : {}),
  };
}

export const copyOfWhatsappCampaign = (t: T, source: WhatsappCampaignSource): WhatsappCampaignValues => asCopy(t, fromWhatsappCampaign(t, source));

/** The boxes of a button as the API takes them: the one that counts, or both while nobody can say which that is. */
function buttonInput({ index, value, url }: WhatsappCampaignButton, ours: boolean | null): WhatsappCampaignButton {
  return { index, value: ours === true ? '' : value.trim(), url: ours === false ? '' : url.trim() };
}

/** What the message says, as the API takes it. */
export const toMessageInput = (values: WhatsappCampaignValues, rules: MessageRules): WhatsappMessageInput => ({
  wa_campaign_name: values.wa_campaign_name,
  template_params: values.template_params.map(({ value }) => value.trim()),
  media: toMediaInput(values),
  buttons: values.buttons.map((button) => buttonInput(button, rules.isOurs(values.wa_campaign_name, button.index))),
});

/** The form as the API takes it, kept as a draft. Null while no audience is picked, which the API needs even of a draft. */
export function toDraftInput(values: WhatsappCampaignValues, id: string | undefined, rules: MessageRules): WhatsappCampaignInput | null {
  const audience = toAudienceInput(values.audience);
  if (!audience) return null;
  return {
    ...(id ? { id } : {}),
    name: values.name.trim(),
    description: values.description.trim(),
    audience,
    ...toMessageInput(values, rules),
    repeat_every_days: audience.kind === 'LIST' ? Number(values.repeat_every_days) : 0,
    include_unnamed: values.include_unnamed,
    ignore_quiet: values.ignore_quiet,
    schedule: { when: 'DRAFT' },
  };
}
