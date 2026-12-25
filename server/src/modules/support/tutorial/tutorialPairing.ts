import { GraphQLError } from 'graphql';
import type { Types } from 'mongoose';
import { toObjectId } from './tutorial.mappers';
import { TutorialModel } from './tutorial.model';
import type { TutorialInput } from './tutorial.validator';

/**
 * "This is the other language of that video": both recordings end up with one
 * pair_key, which is what makes them one video everywhere. Permission to change
 * the other recording is checked by the resolver.
 */

/** The video being saved, as stored; null for a new one. */
export interface PairSelf {
  _id: Types.ObjectId;
  portal?: string | null;
  pair_key?: string | null;
}

export interface Pairing {
  key: string;
  partner: Types.ObjectId;
}

const refuse = (message: string) => new GraphQLError(message, { extensions: { code: 'BAD_USER_INPUT', field: 'pair_with' } });

/** The portal the video will be filed under once this save is done. */
const portalAfter = (input: TutorialInput, self: PairSelf | null): string | null =>
  (input.portal === undefined ? self?.portal : input.portal) || null;

/** The key both recordings will carry: the other's when it has one, else this one's, else one made from the other's id. */
export function planPairing(input: TutorialInput, self: PairSelf | null): Promise<Pairing | null> {
  return input.pair_with ? pairWith(input.pair_with, input, self) : Promise.resolve(null);
}

async function pairWith(pairWithId: string, input: TutorialInput, self: PairSelf | null): Promise<Pairing> {
  const partner = toObjectId(pairWithId, 'pair_with');
  if (self && String(self._id) === String(partner)) throw refuse('A video cannot be paired with itself');
  const other = await TutorialModel.findById(partner).select('language portal pair_key').lean();
  if (!other) throw refuse('The other language video no longer exists');
  if (other.language === input.language) throw refuse('Pick the recording in the other language');
  if ((other.portal || null) !== portalAfter(input, self)) throw refuse('Both languages must be filed under the same portal');

  const key = other.pair_key || input.pair_key || self?.pair_key || `PAIR-${String(partner).toUpperCase()}`;
  const taken = await TutorialModel.exists({ pair_key: key, _id: { $nin: [partner, ...(self ? [self._id] : [])] } });
  if (taken) throw refuse('That video is already paired with another recording');
  return { key, partner };
}

/** Writes the key onto the other recording, once this one has been saved. */
export async function linkPartner(pairing: Pairing | null): Promise<void> {
  if (pairing) await TutorialModel.updateOne({ _id: pairing.partner }, { $set: { pair_key: pairing.key } });
}
