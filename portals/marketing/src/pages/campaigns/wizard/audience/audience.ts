import { z } from 'zod';
import type { T } from '../../labels';
import type { CampaignAudienceChoice, CampaignAudienceInput, CampaignAudienceKind, CampaignAudienceList, CampaignContact } from '../../queries';

/** The audiences a wizard can offer: a saved list, or one of the ready-made ones. */
export const PICKED_KINDS = ['LIST', 'ALL_USERS', 'SUBSCRIBERS'] as const;
export type PickedKind = (typeof PICKED_KINDS)[number];

/** The audiences no wizard makes and a campaign saved through the API may have: kept as they came, until another is picked. */
export const KEPT_KINDS = ['PEOPLE', 'NUMBERS'] as const;
export type KeptKind = (typeof KEPT_KINDS)[number];

/** What a picker offers beside the saved lists. A wizard names a kept kind only for the campaign that has it. */
export type ReadyMade = Exclude<PickedKind, 'LIST'> | KeptKind;

/** Who a campaign goes to, as the form holds it. */
export interface AudienceValue {
  /** Empty until one is picked. */
  kind: PickedKind | KeptKind | '';
  list_id: string;
  exclude_list_ids: string[];
  /** People taken out by hand, and added by hand, by key. */
  removed?: string[];
  forced?: string[];
  /** For PEOPLE: the accounts it was saved with. */
  people?: string[];
  /** For NUMBERS: the numbers it was saved with. */
  numbers?: CampaignContact[];
}

export const NO_AUDIENCE: AudienceValue = { kind: '', list_id: '', exclude_list_ids: [] };

/** The server refuses more. */
export const MAX_EXCLUDED = 20;
export const MAX_BY_HAND = 1_000;

const byHandSchema = (t: T) => z.array(z.string()).max(MAX_BY_HAND, t('marketing.campaigns.audience.tooManyByHand', { vars: { max: MAX_BY_HAND } })).optional();

export const audienceSchema = (t: T) =>
  z
    .object({
      kind: z.union([z.literal(''), z.enum(PICKED_KINDS), z.enum(KEPT_KINDS)]),
      list_id: z.string(),
      exclude_list_ids: z.array(z.string()).max(MAX_EXCLUDED, t('marketing.campaigns.audience.tooManyExcluded', { vars: { max: MAX_EXCLUDED } })),
      removed: byHandSchema(t),
      forced: byHandSchema(t),
      people: z.array(z.string()).optional(),
      numbers: z.array(z.object({ name: z.string(), extension: z.string(), number: z.string() })).optional(),
    })
    .refine((value) => value.kind !== '', { error: t('marketing.campaigns.audience.required') });

/** The people picked by hand; nothing of an audience nobody picked any in. */
const byHand = ({ removed = [], forced = [] }: Pick<AudienceValue, 'removed' | 'forced'>) => ({ ...(removed.length > 0 && { removed }), ...(forced.length > 0 && { forced }) });

/** The picked audience as the API takes it; null while none is. */
export function toAudienceInput({ kind, list_id, exclude_list_ids, people, numbers, ...picked }: AudienceValue): CampaignAudienceInput | null {
  const left = { exclude_list_ids, ...byHand(picked) };
  switch (kind) {
    case '':
      return null;
    case 'LIST':
      return { kind, list_id, ...left };
    case 'PEOPLE':
      return { kind, people, ...left };
    case 'NUMBERS':
      return { kind, numbers, ...left };
    default:
      return { kind, ...left };
  }
}

const PICKED: ReadonlySet<string> = new Set(PICKED_KINDS);
const KEPT: ReadonlySet<string> = new Set(KEPT_KINDS);

const isPicked = (kind: CampaignAudienceKind): kind is PickedKind => PICKED.has(kind);

export const isKept = (kind: CampaignAudienceKind | ''): kind is KeptKind => KEPT.has(kind);

/** A saved campaign's audience, as the form holds it. */
export const fromChoice = ({ kind, list_id, exclude_list_ids, ...picked }: CampaignAudienceChoice): AudienceValue => ({
  kind: isPicked(kind) ? kind : '',
  list_id: list_id ?? '',
  exclude_list_ids,
  ...byHand(picked),
});

/** One line of the picker. */
export interface AudienceOption {
  key: string;
  kind: PickedKind | KeptKind;
  list: CampaignAudienceList | null;
}

const READY: Readonly<Record<ReadyMade, AudienceOption>> = {
  ALL_USERS: { key: 'ALL_USERS', kind: 'ALL_USERS', list: null },
  SUBSCRIBERS: { key: 'SUBSCRIBERS', kind: 'SUBSCRIBERS', list: null },
  PEOPLE: { key: 'PEOPLE', kind: 'PEOPLE', list: null },
  NUMBERS: { key: 'NUMBERS', kind: 'NUMBERS', list: null },
};

const ofList = (list: CampaignAudienceList): AudienceOption => ({ key: list.id, kind: 'LIST', list });

/** Every audience that can be picked, in the order it is grouped: ready-made, accounts, leads. */
export function audienceOptions(lists: readonly CampaignAudienceList[], readyMade: readonly ReadyMade[]): AudienceOption[] {
  const of = (kind: CampaignAudienceList['kind']) => lists.filter((list) => list.kind === kind).map(ofList);
  return [...readyMade.map((kind) => READY[kind]), ...of('IN_APP'), ...of('CRM')];
}

/** The line a value stands for; null for none, or for a list that has since gone. */
export const optionOf = (options: readonly AudienceOption[], { kind, list_id }: AudienceValue): AudienceOption | null =>
  options.find((option) => option.kind === kind && (option.list?.id ?? '') === (kind === 'LIST' ? list_id : '')) ?? null;
