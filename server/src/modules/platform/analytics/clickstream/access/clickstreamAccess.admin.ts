import { GraphQLError } from 'graphql';
import { Types } from 'mongoose';
import { z } from 'zod';
import { OBJECT_ID_HEX } from '@utils/regex';
import { auditActorName } from '@utils/audit-actor';
import { validate } from '@utils/validate';
import { ROLES } from '@modules/access/user/user.constants';
import { recordClickstreamAudit } from '../audit/clickstreamAudit.recorder';
import { CLICKSTREAM_DEFAULT_ROLE_PERMISSIONS, CLICKSTREAM_HUMAN_ONLY, CLICKSTREAM_PERMISSIONS, type ClickstreamPermission } from '../clickstream.permissions';
import { ClickstreamAccessGrantModel, type IClickstreamAccessGrant } from './clickstreamAccess.model';
import { clickstreamCan, SUPER_ADMIN, type ClickstreamActor } from './clickstreamAccess';

/**
 * Access Management for Clickstream & Behaviour: what each role holds and who
 * was given what in person (with a reason, and an end date for a person). Only
 * someone who holds a permission can give it; the Super Admin always holds
 * everything and cannot be changed. Every change is in the audit log.
 */

const DAY_MS = 24 * 3_600_000;
const MAX_PERSON_DAYS = 90;

const grantInput = z
  .object({
    subject_type: z.enum(['ROLE', 'USER']),
    subject: z.string().trim().min(1).max(60),
    permissions: z.array(z.enum(CLICKSTREAM_PERMISSIONS)).max(CLICKSTREAM_PERMISSIONS.length),
    note: z.string().trim().max(300).default(''),
    expires_at: z.string().datetime({ offset: true }).nullish(),
  })
  .strict()
  .refine((input) => (input.subject_type === 'ROLE' ? (ROLES as readonly string[]).includes(input.subject) : OBJECT_ID_HEX.test(input.subject)), {
    path: ['subject'],
    message: 'Pick a role from the list, or a person',
  })
  .refine((input) => input.subject !== SUPER_ADMIN, { path: ['subject'], message: 'The Super Admin always has every permission' })
  .refine((input) => input.subject_type === 'ROLE' || input.note.length >= 3, { path: ['note'], message: 'Say why this person needs it' })
  .refine(
    (input) => input.subject_type === 'ROLE' || (Boolean(input.expires_at) && new Date(input.expires_at ?? 0).getTime() <= Date.now() + MAX_PERSON_DAYS * DAY_MS),
    { path: ['expires_at'], message: `A person's access must end within ${MAX_PERSON_DAYS} days` }
  );

async function toPub(grant: IClickstreamAccessGrant) {
  return {
    id: String(grant._id),
    subject_type: grant.subject_type,
    subject: grant.subject,
    subject_name: grant.subject_type === 'USER' ? await auditActorName(grant.subject) : grant.subject,
    permissions: [...grant.permissions],
    note: grant.note,
    expires_at: grant.expires_at?.toISOString() ?? null,
    updated_by_name: grant.updated_by_id ? await auditActorName(grant.updated_by_id) : '',
    updated_at: grant.updated_at.toISOString(),
  };
}

export const clickstreamAccessAdmin = {
  mine: (actor: ClickstreamActor) => ({ user_id: actor.id, actor_kind: actor.kind, permissions: [...actor.permissions] }),

  async overview() {
    const grants = await ClickstreamAccessGrantModel.find().sort({ subject_type: 1, subject: 1 });
    const byRole = new Map(grants.filter((grant) => grant.subject_type === 'ROLE').map((grant) => [grant.subject, grant]));
    const managed = [SUPER_ADMIN, ...Object.keys(CLICKSTREAM_DEFAULT_ROLE_PERMISSIONS), ...[...byRole.keys()].filter((role) => !(role in CLICKSTREAM_DEFAULT_ROLE_PERMISSIONS))];
    const roles = managed.map((role) => {
      const defaults: readonly ClickstreamPermission[] = role === SUPER_ADMIN ? CLICKSTREAM_PERMISSIONS : CLICKSTREAM_DEFAULT_ROLE_PERMISSIONS[role] ?? [];
      const grant = byRole.get(role);
      return { role, permissions: [...(grant?.permissions ?? defaults)], default_permissions: [...defaults], customized: Boolean(grant), locked: role === SUPER_ADMIN };
    });
    const people = await Promise.all(grants.filter((grant) => grant.subject_type === 'USER').map(toPub));
    return { permissions: [...CLICKSTREAM_PERMISSIONS], human_only: [...CLICKSTREAM_HUMAN_ONLY], roles, people };
  },

  async save(raw: unknown, actor: ClickstreamActor) {
    const input = await validate(grantInput, raw);
    const current = await ClickstreamAccessGrantModel.findOne({ subject_type: input.subject_type, subject: input.subject }).lean();
    const already = new Set<string>(current?.permissions ?? (input.subject_type === 'ROLE' ? CLICKSTREAM_DEFAULT_ROLE_PERMISSIONS[input.subject] ?? [] : []));
    const beyond = input.permissions.find((permission) => !already.has(permission) && !clickstreamCan(actor, permission));
    if (beyond) {
      await recordClickstreamAudit({ category: 'SECURITY', action: 'saveClickstreamAccess', outcome: 'DENIED', actor, message: `Cannot give ${beyond}` });
      throw new GraphQLError('You can only give permissions you hold yourself.', { extensions: { code: 'FORBIDDEN' } });
    }
    const grant = await ClickstreamAccessGrantModel.findOneAndUpdate(
      { subject_type: input.subject_type, subject: input.subject },
      { $set: { permissions: [...new Set(input.permissions)], note: input.note, expires_at: input.expires_at ? new Date(input.expires_at) : null, updated_by_id: actor.id } },
      { new: true, upsert: true }
    );
    await recordClickstreamAudit({
      category: 'ACCESS', action: 'saveClickstreamAccess', actor, reason: input.note,
      before: current ? { permissions: current.permissions } : null, after: { subject_type: input.subject_type, subject: input.subject, permissions: input.permissions },
    });
    return toPub(grant);
  },

  async remove(id: string, actor: ClickstreamActor): Promise<boolean> {
    const grant = Types.ObjectId.isValid(id) ? await ClickstreamAccessGrantModel.findByIdAndDelete(id) : null;
    if (!grant) throw new GraphQLError('That access entry no longer exists.', { extensions: { code: 'NOT_FOUND' } });
    await recordClickstreamAudit({ category: 'ACCESS', action: 'removeClickstreamAccess', actor, before: { subject_type: grant.subject_type, subject: grant.subject, permissions: grant.permissions } });
    return true;
  },
};
