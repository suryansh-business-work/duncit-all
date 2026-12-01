import { z } from 'zod';
import type { SimulatorAccessInput } from '@duncit/gql-types';
import { people, text, type RuleMessages } from '../../settings/forms/rules';
import type { PersonAccess, RoleAccess } from '../queries';

/** What a role may do; it may be left with nothing. */
export const roleGrantSchema = () =>
  z.object({ subject: z.array(z.string()), permissions: z.array(z.string()), note: z.string() });

/** What one person may do on top of their roles; nothing on top is no entry at all. */
export const personGrantSchema = (m: RuleMessages) =>
  z.object({ subject: people(m, 1, 1), permissions: z.array(z.string()).min(1, m.pickOne), note: text(m, 0, 300) });

export type GrantForm = z.infer<ReturnType<typeof personGrantSchema>>;

export const BLANK_PERSON: GrantForm = { subject: [], permissions: [], note: '' };

export const toRoleForm = (role: RoleAccess): GrantForm => ({ subject: [role.role], permissions: role.permissions, note: '' });

export const toPersonForm = (person: PersonAccess): GrantForm => ({ subject: [person.subject], permissions: person.permissions, note: person.note });

export const toGrantInput = (subjectType: 'ROLE' | 'USER', form: GrantForm): SimulatorAccessInput => ({
  subject_type: subjectType,
  subject: form.subject.join(''),
  permissions: form.permissions,
  note: form.note,
});
