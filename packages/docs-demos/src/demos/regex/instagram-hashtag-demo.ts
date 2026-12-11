import { isInstagramHashtag } from '@duncit/regex';
import { defineDemo } from '../../types';

interface HashtagMock {
  hashtag: string;
  hindi_hashtag: string;
  only_digits: string;
}

/** Social Accounts › Hashtags: what the search box takes, once the leading # is dropped. */
export const instagramHashtagDemo = defineDemo<HashtagMock>({
  id: 'instagram-hashtag',
  title: 'What Social Accounts › Hashtags accepts as one hashtag',
  note: 'Letters in any script, digits and _ up to 100, without the #. Add a space or a dash, or type only digits, and the row turns false — Instagram would not find it.',
  mock: {
    hashtag: 'runclub',
    hindi_hashtag: 'लखनऊ',
    only_digits: '2026',
  },
  compute: (mock) => ({
    'isInstagramHashtag(hashtag)': isInstagramHashtag(mock.hashtag),
    'isInstagramHashtag(hindi_hashtag)': isInstagramHashtag(mock.hindi_hashtag),
    'isInstagramHashtag(only_digits)': isInstagramHashtag(mock.only_digits),
  }),
});
