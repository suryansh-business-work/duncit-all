import { UserModel } from '@modules/access/user/user.model';
import { TutorialCommentModel } from '../../tutorialEngagement.model';
import { TutorialCommentLikeModel, TutorialCommentShareModel } from '../../tutorialCommentEngagement.model';
import { newId } from './tutorial.helpers';

/**
 * A member with a name (and maybe a photo); the id comments are written under.
 * A blank first name is an id with no account behind it, which has no name to show.
 */
export async function person(first: string, last = '', photo = ''): Promise<string> {
  if (!first) return newId();
  const user = await UserModel.create({
    auth: { email: `${first.toLowerCase()}-${newId()}@example.com` },
    profile: { first_name: first, last_name: last, profile_photo: photo },
  });
  return String(user._id);
}

/** Builds the indexes the comment tests lean on (the like and share locks are unique ones). */
export const buildCommentIndexes = () =>
  Promise.all([TutorialCommentModel.createIndexes(), TutorialCommentLikeModel.createIndexes(), TutorialCommentShareModel.createIndexes()]);

/** The comment row as stored. */
export async function stored(id: string) {
  const doc = await TutorialCommentModel.findById(id).lean();
  if (!doc) throw new Error('comment gone');
  return doc;
}

/** The ids of a page, in the order it came. */
export const idsOf = (page: { rows: { id: string }[] }) => page.rows.map((row) => row.id);

/** The texts of a page, in the order it came. */
export const textsOf = (page: { rows: { text: string }[] }) => page.rows.map((row) => row.text);
