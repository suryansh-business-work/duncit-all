import { z } from 'zod';
import type { SimulatorAccountAccessInput } from '@duncit/gql-types';
import { people, type RuleMessages } from '../../settings/forms/rules';
import type { AccountRow } from '../queries';

const PEOPLE_MAX = 100;

export const accountAccessSchema = (m: RuleMessages) =>
  z.object({
    /** One person, as a list: the people field holds lists. */
    owner: people(m, 1, 1),
    authorized_user_ids: people(m, 0, PEOPLE_MAX),
    authorized_roles: z.array(z.string()),
  });

export type AccountAccessForm = z.infer<ReturnType<typeof accountAccessSchema>>;

export const toAccountAccessForm = (row: AccountRow): AccountAccessForm => ({
  owner: [row.owner_id],
  authorized_user_ids: row.authorized_user_ids,
  authorized_roles: row.authorized_roles,
});

export const toAccountAccessInput = (form: AccountAccessForm): SimulatorAccountAccessInput => ({
  owner_id: form.owner.join(''),
  authorized_user_ids: form.authorized_user_ids,
  authorized_roles: form.authorized_roles,
});
