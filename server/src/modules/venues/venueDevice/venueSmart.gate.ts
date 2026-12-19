import type { GraphQLContext } from '@context';
import { requireAuth } from '@middleware/rbac';
import { sessionArg } from './venueSmart.shared';

type RootField = (parent: unknown, args: never, ctx: GraphQLContext, info: never) => unknown;

/** Nobody: no Duncit session and no device session. Whether the one given is good is the resolver's check. */
const requireCaller = (ctx: GraphQLContext, args: { deviceSession?: unknown } | undefined) => {
  if (!sessionArg(args?.deviceSession)) requireAuth(ctx);
};

/**
 * Puts the sign-in check first on a Venue Smart map's Query/Mutation fields:
 * a caller with neither a Duncit session nor a device session is refused
 * (UNAUTHENTICATED) before a flag is read, an id is looked up or an input is
 * parsed, so nobody can learn which cameras exist or which features are on.
 * Wrap it OUTSIDE gateResolvers.
 *
 * `open` names the fields that identify their caller another way: a pairing
 * code, a table's QR token, or a device session that is the call's whole proof.
 */
export function signedInFirst<T extends { Query: object; Mutation: object }>(map: T, open: readonly string[] = []): T {
  const guard = (root: object) =>
    Object.fromEntries(
      Object.entries(root as Record<string, RootField>).map(([field, resolve]) => {
        if (open.includes(field)) return [field, resolve];
        const guarded: RootField = async (parent, args, ctx, info) => {
          requireCaller(ctx, args);
          return await resolve(parent, args, ctx, info);
        };
        return [field, guarded];
      })
    );
  return { ...map, Query: guard(map.Query), Mutation: guard(map.Mutation) };
}
