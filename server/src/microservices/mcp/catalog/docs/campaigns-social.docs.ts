import type { FieldDocs } from '../field-docs';
import { CAMPAIGN_ID, CHANNEL, nameArgs, scheduleArgs } from './campaigns.docs';

/** Marketing › Campaigns › Socials: posts on one network, and what the network says of them. */

export const CAMPAIGN_SOCIAL_DOCS: FieldDocs = {
  'QUERY:socialCampaignNetworks': {
    summary: 'Marketing: Instagram, Facebook, Threads, YouTube, LinkedIn and X: whether posts can go out on each, how many accounts are connected, which figures can be read and what to put right. Read it before planning a social campaign.',
  },
  'QUERY:socialCampaignInsights': {
    summary: "Marketing: everything known of a social campaign: totals, each post, each day, each tracked link and each account. A figure the network does not give has a gap and a why: report those, never a zero. A post with deleted_at was deleted or archived on the network, between last_seen_at and then; no network says who did it, so never name anybody.",
    args: { channel: CHANNEL, id: CAMPAIGN_ID },
  },
  'QUERY:socialCampaignDeletedPosts': {
    summary: 'Marketing: how many posts of social campaigns were deleted on each network since somebody last acknowledged them. Which ones is in marketing_campaigns_table (deleted_posts) and marketing_social_campaign_insights (deleted_at).',
  },
  'MUTATION:saveSocialCampaign': {
    summary: "Marketing: save a campaign of posts on one network. With schedule DRAFT nothing is published; NOW publishes as the brand and LATER books it, so only on a yes. Organic posts only: paid ads are not made here. A marketing editor's posts always wait for approval. A refused NOW or LATER keeps the campaign as a draft: the error names it, and the field to put right.",
    args: {
      input: 'The whole campaign. A saved post left out is deleted. After a refusal, send the id the error gave as input.id to go on with the same draft.',
      ...nameArgs,
      'input.channel': 'INSTAGRAM, FACEBOOK, THREADS, YOUTUBE, LINKEDIN or X. It cannot be changed later.',
      'input.account_ids': 'Connected accounts of that network, at most 20. Ask the user which.',
      'input.posts': 'Its posts in order, at most 30.',
      'input.posts[].id': 'The id of a saved post of this campaign, to change it; left out, a new post is made.',
      'input.posts[].idea_id': 'For a new post: the content idea it was made from.',
      'input.posts[].reel_project_id': 'For a new post: the Reel Studio project it was made from.',
      'input.posts[].pod_id': 'For a new post: the pod it is about.',
      'input.posts[].text': "What the post says. A link in it becomes the campaign's own tracked one when it goes out.",
      'input.posts[].media[].url': 'A file in the Duncit media store, never one from another site.',
      'input.posts[].media[].type': 'What the file is.',
      'input.posts[].media[].height': 'In pixels, when known.',
      'input.posts[].media[].duration_s': 'For a video: its length in seconds, when known.',
      'input.posts[].scheduled_at': 'A time of its own, as an ISO instant with its offset. Left out, it goes out with the campaign.',
      ...scheduleArgs('input.schedule'),
    },
  },
  'MUTATION:refreshSocialCampaignInsights': { summary: "Marketing: ask the network now about a social campaign's posts, whether it still has them included, at most once a minute. Nothing is published.", args: { id: CAMPAIGN_ID } },
  'MUTATION:acknowledgeSocialCampaignDeletions': {
    summary: 'Marketing: say that the deleted posts of a social campaign have been seen, so they are no longer counted as news. They stay marked as deleted, and nothing changes on the network. Only once the user has been told which posts are gone.',
    args: { id: CAMPAIGN_ID },
  },
  'MUTATION:acknowledgeSocialChannelDeletions': {
    summary: "Marketing: say that every deleted post of one network's social campaigns has been seen, as the sidebar's Mark all as seen does. They stay marked as deleted, and nothing changes on the network. Returns how many were still counted. Only once the user has been told which posts are gone (marketing_campaigns_table with deleted_only).",
    args: { channel: 'INSTAGRAM, FACEBOOK, THREADS, YOUTUBE, LINKEDIN or X. Any other channel is refused.' },
  },
};
