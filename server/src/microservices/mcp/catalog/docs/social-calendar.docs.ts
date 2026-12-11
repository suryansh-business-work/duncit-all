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
  'QUERY:socialPublishCheck': {
    summary:
      'Marketing: a dry run of a post before it is created or changed. Answers every network rule and Publishing Guard limit it would be refused for (daily limit, minimum gap, same picture or video, almost the same text, the pod it promotes, the emergency stop) without saving or sending anything. Run it first and show the user each problem; never work around one.',
    args: { id: 'The post being changed, so it is not compared with itself; left out for a new post.' },
  },
  'MUTATION:saveSocialPublishGuard': {
    summary:
      'Marketing (managers): change the Publishing Guard limits every post must keep. Read marketing_social_publish_guard first and show the user the old and new value of each limit; change only what they asked for. Loosening a limit lets posts through that it refused before.',
    args: {
      'input.daily_limit': { text: 'Posts to one account in any 24 hours.', minimum: 1, maximum: 50 },
      'input.min_interval_minutes': { text: 'Minutes between two posts to one account; 0 lets them share a minute.', minimum: 0, maximum: 1440 },
      'input.duplicate_window_days': { text: 'Days back and ahead a post is compared for the same media or text; 0 turns both checks off.', minimum: 0, maximum: 90 },
      'input.caption_similarity': { text: 'How alike two captions may be, in percent, before the second is refused.', minimum: 50, maximum: 100 },
    },
  },
  'MUTATION:setSocialPublishingStopped': {
    summary:
      'Marketing (managers): the emergency stop. stopped true sends nothing from then on (due posts wait in the queue); false starts publishing again, and every post that fell due meanwhile goes out, oldest first. Only on the user’s explicit word, with their reason.',
    args: { reason: 'Why publishing is stopped, in the user’s words; required when stopped is true, at most 300 characters.' },
  },
};
