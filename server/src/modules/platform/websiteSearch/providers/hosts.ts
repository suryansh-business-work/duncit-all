import type { PipelineStage, Types } from 'mongoose';
import { HostModel } from '@modules/venues/host/host.model';
import { UserModel } from '@modules/access/user/user.model';
import { snippetOf, wordRegex } from '../websiteSearch.text';
import type { WebsiteSearchProvider } from '../websiteSearch.types';
import { picture } from './media';

interface HostRow {
  _id: Types.ObjectId;
  user_id: Types.ObjectId;
  profile: {
    first_name?: string;
    last_name?: string;
    username?: string;
    bio?: string;
    city?: string;
    profile_photo?: string;
  };
  visibility?: string;
}

/** What one word may match on a host. A private profile gives away only its name. */
const wordClause = (word: string): Record<string, unknown> => {
  const rx = wordRegex(word);
  const open = { 'user.metadata.profile_visibility': { $ne: 'PRIVATE' } };
  return {
    $or: [
      { 'user.profile.first_name': rx },
      { 'user.profile.last_name': rx },
      { 'user.profile.username': rx },
      { tags: rx },
      { 'host_categories.super_category_name': rx },
      { 'host_categories.category_name': rx },
      { 'host_categories.sub_category_name': rx },
      { ...open, 'user.profile.city': rx },
      { ...open, 'user.profile.bio': rx },
    ],
  };
};

/**
 * Approved hosts, shown as their public profile. Only the profile fields named
 * in the projection ever leave the database: a host record also holds identity
 * documents, a bank account and a phone number.
 */
export const searchHosts: WebsiteSearchProvider = async ({ words, limit, urls }) => {
  const stages: PipelineStage[] = [
    { $match: { status: 'APPROVED', is_active: { $ne: false } } },
    { $lookup: { from: UserModel.collection.name, localField: 'user_id', foreignField: '_id', as: 'user' } },
    { $unwind: '$user' },
    {
      $match: {
        'user.metadata.deleted_at': null,
        'user.metadata.status': 'ACTIVE',
        $and: words.map(wordClause),
      },
    },
  ];
  const [result] = await HostModel.aggregate<{ rows: HostRow[]; counted: { total: number }[] }>([
    ...stages,
    {
      $facet: {
        rows: [
          { $sort: { 'user.profile.first_name': 1, _id: 1 } },
          { $limit: limit },
          {
            $project: {
              user_id: 1,
              visibility: '$user.metadata.profile_visibility',
              'profile.first_name': '$user.profile.first_name',
              'profile.last_name': '$user.profile.last_name',
              'profile.username': '$user.profile.username',
              'profile.bio': '$user.profile.bio',
              'profile.city': '$user.profile.city',
              'profile.profile_photo': '$user.profile.profile_photo',
            },
          },
        ],
        counted: [{ $count: 'total' }],
      },
    },
  ]);
  const hits = result.rows.map(({ _id, user_id, profile, visibility }) => {
    const open = visibility !== 'PRIVATE';
    const handle = profile.username || String(user_id);
    return {
      id: String(_id),
      title: [profile.first_name, profile.last_name].filter(Boolean).join(' ') || handle,
      snippet: open ? snippetOf(profile.bio, words) : '',
      url: `${urls.mwebUrl}/hosts/${encodeURIComponent(handle)}`,
      image_url: picture(profile.profile_photo),
      place: open ? (profile.city ?? '') : '',
      starts_at: '',
    };
  });
  return { total: result.counted[0]?.total ?? 0, hits };
};
