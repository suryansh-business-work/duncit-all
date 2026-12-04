import { Types } from 'mongoose';
import { GraphQLError } from 'graphql';
import type { GraphQLContext } from '@context';
import { assertScope, requireRole } from '@middleware/rbac';
import { UserModel } from '@modules/access/user/user.model';

/**
 * Who may read one member's time in the app: the admins who see the member's
 * Activity tab (a city admin only for members of their own city, the same
 * place check the member's own record makes) and the Analytics staff.
 */
export const USER_TIME_READERS: readonly string[] = ['SUPER_ADMIN', 'CITY_ADMIN', 'ANALYTICS_MANAGER'];

export async function assertMayReadUserTime(ctx: GraphQLContext, userId: string): Promise<void> {
  requireRole(ctx, USER_TIME_READERS);
  if (!Types.ObjectId.isValid(userId)) {
    throw new GraphQLError('That is not a member id.', { extensions: { code: 'BAD_USER_INPUT' } });
  }
  const target = await UserModel.findById(userId)
    .select('profile.city profile.zone')
    .lean<{ profile: { city?: string | null; zone?: string | null } } | null>();
  if (target) assertScope(ctx, { city: target.profile.city, zone: target.profile.zone });
}
