import type { FieldDocs } from '../field-docs';

/** Marketing › Social Calendar: several posts at once, how good they are, and the calendar's settings. */

const REFS = 'The posts, as marketing_social_calendar lists them: kind and id together. Only posts the user named or picked.';
const IDS = 'Ids of posts written in Duncit (kind PLANNED in marketing_social_calendar), at most 100. Only posts the user named or picked.';

export const SOCIAL_CALENDAR_DOCS: FieldDocs = {
  'QUERY:socialNextFreeTimes': {
    args: { platforms: 'The networks the post goes to; left out, every posting time counts.', count: { text: 'How many times; 1 when left out.', minimum: 1, maximum: 20 } },
  },
  'QUERY:socialPostQuality': {
    args: { kind: 'As marketing_social_calendar gives it.', id: "The post's id in marketing_social_calendar." },
  },
  'MUTATION:checkSocialPostsQuality': {
    summary: "Marketing: have the AI judge up to 10 posts on the team's quality parameters and keep the result. Every post is one AI call on Duncit's own key. A post that could not be checked has a message: report it, never make up a score.",
    args: { posts: REFS },
  },
  'MUTATION:checkSocialDraftQuality': {
    summary: "Marketing: have the AI judge a post that is not saved, on the team's quality parameters. One AI call on Duncit's own key; nothing is kept. Show the user the suggested text before using it.",
  },
  'MUTATION:deleteSocialCalendarPosts': {
    summary: 'Marketing: delete up to 100 posts. Without from_networks they go from Duncit only, and a post that is already out stays on its network. With from_networks (managers only) each is first taken down from its networks, for everybody and for good. Show the user the posts and ask which of the two they want; never set from_networks unless they said so. Report every post that was not deleted, with its message.',
    args: { posts: REFS, from_networks: 'true takes the posts down from Instagram, Facebook and the others too. It cannot be undone.' },
  },
  'MUTATION:rescheduleSocialPosts': {
    args: {
      ids: IDS,
      scheduled_at: 'The time every post goes out at, as an ISO instant with its offset. Give this or shift_minutes.',
      shift_minutes: 'How far each post moves, in minutes; back when negative.',
    },
  },
  'MUTATION:moveSocialPostsToDrafts': { args: { ids: IDS } },
  'MUTATION:labelSocialPosts': {
    args: { ids: IDS, add: 'Labels to put on, at most 10 on one post and 40 characters each.', remove: 'Labels to take off, whatever their capitals.' },
  },
  'MUTATION:saveSocialCalendarSettings': {
    args: {
      input: 'Only the parts to change; read marketing_social_calendar_settings first, because a list given replaces the whole list.',
      'input.quality_parameters': 'What every post is judged by, one sentence each: at least 1 and at most 20, 160 characters each.',
      'input.quality_min_score': { minimum: 0, maximum: 100 },
      'input.labels': 'At most 30, 40 characters each.',
      'input.hashtag_groups': 'At most 20, each with its own name.',
      'input.posting_times': 'At most 70 a week.',
      'input.posting_times[].weekday': { minimum: 1, maximum: 7 },
      'input.weekly_goals[].posts': { minimum: 1, maximum: 100 },
    },
  },
};
