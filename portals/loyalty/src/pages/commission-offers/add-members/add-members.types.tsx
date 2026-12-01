import { z } from 'zod';
import type { Translator } from '@duncit/app-settings';
import type { AddMembersInput, OfferAudienceList, OfferCandidate, OfferGroup, OfferGroups } from '../queries';

export interface AddMembersValues {
  groups: OfferGroup[];
  lists: OfferAudienceList[];
  hosts: OfferCandidate[];
  venues: OfferCandidate[];
}

export interface AddMembersFormProps {
  open: boolean;
  offerId: string;
  /** Published: whoever is added is emailed and messaged at once. */
  messagesNow: boolean;
  groups: OfferGroups;
  busy: boolean;
  errorMessage?: string | null;
  onCancel: () => void;
  onSubmit: (input: AddMembersInput) => Promise<void> | void;
}

export const BLANK_ADD_MEMBERS: AddMembersValues = { groups: [], lists: [], hosts: [], venues: [] };

const candidate = z.object({
  id: z.string(),
  kind: z.enum(['HOST', 'VENUE']),
  name: z.string(),
  detail: z.string(),
  already_added: z.boolean(),
});

/** Somebody has to be named, one way or another; which way is up to the admin. */
export const makeAddMembersSchema = (t: Translator['t']) =>
  z
    .object({
      groups: z.array(z.enum(['ALL_HOSTS', 'NEW_HOSTS', 'EXISTING_HOSTS', 'ALL_VENUES'])),
      lists: z.array(z.object({ id: z.string(), name: z.string(), count: z.number() })),
      hosts: z.array(candidate),
      venues: z.array(candidate),
    })
    .superRefine((v, ctx) => {
      if (v.groups.length + v.lists.length + v.hosts.length + v.venues.length === 0) {
        ctx.addIssue({ code: 'custom', path: ['groups'], message: t('loyalty.commissionOffers.addNobody') });
      }
    });

const ids = (rows: readonly { id: string }[]) => rows.map((row) => row.id);

export const toAddMembersInput = (values: AddMembersValues): AddMembersInput => ({
  groups: values.groups,
  audience_list_ids: ids(values.lists),
  host_user_ids: ids(values.hosts),
  venue_ids: ids(values.venues),
});
