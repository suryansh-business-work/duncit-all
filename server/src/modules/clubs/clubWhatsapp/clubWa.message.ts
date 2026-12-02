import { GraphQLError } from 'graphql';
import { Types } from 'mongoose';
import { z } from 'zod';
import { logs } from '@observability/log';
import { getUrlConfigs } from '@config/url-configs';
import { validate } from '@utils/validate';
import { trimTrailingSlash } from '@utils/url';
import { ClubFollowerModel } from '@modules/access/user/relations/clubFollower.model';
import { ClubModel } from '@modules/clubs/club/club.model';
import { notifyEach } from '@services/notify/notify.service';
import { recipientName } from '@services/notify/notify.recipients';
import { forEachFollowerBatch } from './clubWa.followers';
import { ClubWaSettingsModel } from './clubWa.model';

/** A club may write to all its followers once in this long. */
export const CLUB_MESSAGE_GAP_MS = 24 * 60 * 60 * 1000;

const NO_ONE = new Set<string>();

/** Meta refuses a template value with a line break, a tab or four spaces in a row, so the update is one tidy line. */
const oneLine = (value: string) => value.replaceAll(/\s+/g, ' ').trim();

const messageInput = z.object({
  update: z.string().transform(oneLine).pipe(z.string().min(10, 'Write at least 10 characters.').max(500, 'Keep it under 500 characters.')),
  link: z
    .string()
    .trim()
    .optional()
    .refine((value) => !value || (URL.canParse(value) && new URL(value).protocol === 'https:'), 'Use an https:// address.'),
});

const refused = (message: string) => new GraphQLError(message, { extensions: { code: 'TOO_MANY_REQUESTS', field: 'update' } });

/**
 * A club writes one update to every follower, on AiSensy's approved USER_CLUB_MESSAGE
 * template: fixed words around the club's update and a link (the club's page when none is
 * given). Once a day per club — the slot is taken atomically, so two admins pressing Send
 * together send once. The fan-out runs in the background; each send still passes the
 * WhatsApp funnel (template approved, scenario on, the person's consent) and its log.
 */
export async function messageClubFollowers(clubId: Types.ObjectId, raw: unknown, actorName: string) {
  const input = await validate(messageInput, raw);
  const club = await ClubModel.findById(clubId).select('club_id club_name').lean<{ club_id: string; club_name: string }>();
  if (!club) throw new GraphQLError('Club not found', { extensions: { code: 'NOT_FOUND' } });
  const now = new Date();
  await ClubWaSettingsModel.updateOne({ club_id: clubId }, { $setOnInsert: { club_id: clubId } }, { upsert: true });
  const slot = await ClubWaSettingsModel.findOneAndUpdate(
    { club_id: clubId, $or: [{ last_follower_message_at: null }, { last_follower_message_at: { $lte: new Date(now.getTime() - CLUB_MESSAGE_GAP_MS) } }] },
    { $set: { last_follower_message_at: now } },
    { new: true }
  ).lean();
  if (!slot) throw refused('This club already wrote to its followers in the last 24 hours.');

  const followers = await ClubFollowerModel.countDocuments({ club_id: clubId });
  const urls = await getUrlConfigs();
  const link = input.link || `${trimTrailingSlash(urls.mwebUrl)}/club/${club.club_id}`;
  const entityId = `club-message:${String(clubId)}:${now.getTime()}`;
  forEachFollowerBatch(clubId, NO_ONE, (ids, users) =>
    notifyEach(
      ids.flatMap((id) => {
        const user = users.get(id);
        if (!user) return [];
        const name = recipientName(user);
        return [{ event: 'USER_CLUB_MESSAGE', entityId, user, name, params: [name, club.club_name, input.update, link] }];
      })
    )
  )
    .then((sent) => logs.server.info('clubWa.message', 'sent', { club_id: String(clubId), handed_over: sent, by: actorName }))
    .catch((error) => logs.server.error('clubWa.message', 'fanOut', { error, club_id: String(clubId) }));

  return { followers, next_allowed_at: new Date(now.getTime() + CLUB_MESSAGE_GAP_MS).toISOString() };
}
