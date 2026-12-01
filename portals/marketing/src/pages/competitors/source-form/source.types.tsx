import { z } from 'zod';
import { fallbackT, type Translate } from '@duncit/shell';
import { LIMITS } from '../limits';
import { SOURCE_KINDS, type Owner, type SourceKind } from '../types';

/** The three ways in: a pasted link or handle, a WhatsApp group, or one of our own connected accounts. */
export const SOURCE_WAYS = ['LINK', 'WHATSAPP', 'ACCOUNT'] as const;
export type SourceWay = (typeof SOURCE_WAYS)[number];

export const AUTO_KIND = 'AUTO';

export interface SourceFormValues {
  way: SourceWay;
  link: string;
  /** AUTO lets the address decide. */
  kind: SourceKind | typeof AUTO_KIND;
  label: string;
  group: string;
  account: string;
}

export const BLANK_SOURCE: SourceFormValues = { way: 'LINK', link: '', kind: AUTO_KIND, label: '', group: '', account: '' };

/** A connected account is ours, so only a business has that way in. */
export const waysFor = (owner: Owner): readonly SourceWay[] => (owner === 'OWN' ? SOURCE_WAYS : SOURCE_WAYS.filter((way) => way !== 'ACCOUNT'));

/** Every network a pasted link or handle can be on; a group is picked from the list instead. */
export const LINK_KINDS = SOURCE_KINDS.filter((kind) => kind !== 'WHATSAPP_GROUP');

export const sourceSchema = (t: Translate = fallbackT) =>
  z
    .object({
      way: z.enum(SOURCE_WAYS),
      link: z.string().trim().max(LIMITS.link, t('marketing.competitors.form.tooLong', { vars: { max: String(LIMITS.link) } })),
      kind: z.union([z.literal(AUTO_KIND), z.enum(SOURCE_KINDS)]),
      label: z.string().trim().max(LIMITS.label, t('marketing.competitors.form.tooLong', { vars: { max: String(LIMITS.label) } })),
      group: z.string(),
      account: z.string(),
    })
    .superRefine((values, ctx) => {
      const need = (path: keyof SourceFormValues, message: string) => ctx.addIssue({ code: 'custom', path: [path], message });
      // Google Maps is searched for by the competitor's own name, so it needs no address.
      if (values.way === 'LINK' && !values.link && values.kind !== 'GOOGLE_PLACE') need('link', t('marketing.competitors.form.linkNeeded'));
      if (values.way === 'WHATSAPP' && !values.group) need('group', t('marketing.competitors.form.groupNeeded'));
      if (values.way === 'ACCOUNT' && !values.account) need('account', t('marketing.competitors.form.accountNeeded'));
    });

const MAPS_LINK = 'https://maps.google.com/';

/** Only the way that was picked is sent. */
export function toSourceInput(values: SourceFormValues, owner: Owner, ownerId: string) {
  const whose = owner === 'OWN' ? { business_id: ownerId } : { competitor_id: ownerId };
  const base = { ...whose, label: values.label };
  if (values.way === 'WHATSAPP') return { ...base, whatsapp_group_jid: values.group };
  if (values.way === 'ACCOUNT') return { ...base, social_account_id: values.account };
  return { ...base, link: values.link || MAPS_LINK, kind: values.kind === AUTO_KIND ? null : values.kind };
}

export interface SourceFormProps {
  owner: Owner;
  busy: boolean;
  onSubmit: (values: SourceFormValues) => Promise<boolean>;
  onCancel: () => void;
}
