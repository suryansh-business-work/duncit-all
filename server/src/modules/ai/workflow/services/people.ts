import { Types } from 'mongoose';
import { UserModel } from '@modules/access/user/user.model';

/** Display names for the ids a row carries. */

interface NameDoc {
  _id: Types.ObjectId;
  profile?: { first_name?: string | null; last_name?: string | null };
  auth?: { email?: string | null };
}

export async function namesOf(ids: readonly string[]): Promise<ReadonlyMap<string, string>> {
  const valid = [...new Set(ids)].filter((id) => Types.ObjectId.isValid(id));
  if (!valid.length) return new Map();
  const rows = await UserModel.find({ _id: { $in: valid } }).select('profile.first_name profile.last_name auth.email').lean<NameDoc[]>();
  return new Map(
    rows.map((row) => {
      const name = [row.profile?.first_name, row.profile?.last_name].filter(Boolean).join(' ').trim();
      return [String(row._id), name || row.auth?.email || ''];
    })
  );
}
