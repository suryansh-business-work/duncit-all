import { GraphQLError } from 'graphql';
import type { GraphQLContext } from '@context';
import { requireVenueActor, type VenueActor } from '@modules/venues/venueDevice/venueDevice.actor';
import { idField, parseInput } from '@modules/venues/venueDevice/venueSmart.shared';

/**
 * Who may run a venue's reputation: the owner, a manager device, or a Duncit
 * Venues console editor (to help set it up). Speaking for the venue on Google
 * is narrower: only the venue's own people, never Duncit staff.
 */

type Session = string | null | undefined;

const refuse = (message: string): never => {
  throw new GraphQLError(message, { extensions: { code: 'FORBIDDEN' } });
};

export const venueIdOf = (raw: unknown): string => parseInput(idField('Choose a venue'), raw);
export const feedbackIdOf = (raw: unknown): string => parseInput(idField('Choose a feedback'), raw);

/** Read and manage the module (settings, feedback, complaints, QR). */
export const reputationActor = (ctx: GraphQLContext, venueIdRaw: unknown, session: Session): Promise<VenueActor> =>
  requireVenueActor(ctx, venueIdOf(venueIdRaw), session, 'VIEW_INSIGHTS');

/** Publish or delete a reply on Google: the venue's owner or a manager device, never Duncit staff. */
export async function publisherActor(ctx: GraphQLContext, venueIdRaw: unknown, session: Session): Promise<VenueActor> {
  const actor = await reputationActor(ctx, venueIdRaw, session);
  if (actor.staff) refuse('Only the venue can reply on its Google profile');
  return actor;
}

/** Connect Google: a person signs in to Google, so it must be the venue owner on their own session. */
export async function googleOwnerActor(ctx: GraphQLContext, venueIdRaw: unknown): Promise<VenueActor & { userId: string }> {
  const actor = await reputationActor(ctx, venueIdRaw, null);
  if (actor.staff || !actor.userId) return refuse('Only the venue owner can connect Google');
  return { ...actor, userId: actor.userId };
}
