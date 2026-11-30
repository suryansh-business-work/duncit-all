import { Types } from 'mongoose';
import { UserModel } from '@modules/access/user/user.model';

interface NamedAccount {
  _id: Types.ObjectId;
  profile?: { first_name?: string | null; last_name?: string | null } | null;
}

/** Accounts' names by id, in one lookup for however many records point at them. */
export async function accountNames(ids: readonly unknown[]): Promise<Map<string, string>> {
  const texts = ids.map((id) => (id instanceof Types.ObjectId ? id.toHexString() : id)).filter((id) => typeof id === 'string');
  const wanted = [...new Set(texts)].filter((id) => Types.ObjectId.isValid(id));
  if (wanted.length === 0) return new Map();
  const users = await UserModel.find({ _id: { $in: wanted } }).select('profile.first_name profile.last_name').lean<NamedAccount[]>();
  return new Map(users.map((user) => [String(user._id), [user.profile?.first_name, user.profile?.last_name].filter(Boolean).join(' ')]));
}
