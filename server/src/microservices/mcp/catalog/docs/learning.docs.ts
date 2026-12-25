import { MAX_WINDOW_DAYS } from '@modules/crm/marketing/analytics/marketingAnalytics.window';
import {
  COLLEAGUE_MAX_PAGE_SIZE,
  DASHBOARD_DAYS_MAX,
  DASHBOARD_DAYS_MIN,
  MANAGE_MAX_IDS,
  TEAM_MAX_PAGE_SIZE,
} from '@modules/support/tutorial/learning.constants';
import { STAFF_LEARNING_PORTALS } from '@modules/support/tutorial/tutorial.audience';
import { LIBRARY_TABLE } from '@modules/support/tutorial/learningManage.service';
import type { FieldDocs } from '../field-docs';
import { tableText } from './table-text';

/**
 * Learning › the platform behind the Learning console: a person's own progress,
 * the managers' reports, the colleagues comparison, and the video library with
 * its bulk actions. What the player reports as a person watches is not a tool:
 * an agent watches nothing, so the time it would claim would be made up.
 */

const PORTAL_NAME = `The portal the videos are filed under: ${STAFF_LEARNING_PORTALS.join(', ')}.`;
const PORTAL = `${PORTAL_NAME} Left out: every portal the person works in.`;
const PERSON = 'The person’s user id, from the team overview or the Users console. Never guess it.';
const DAY = 'A day written yyyy-MM-dd in the admin’s time zone.';
const WINDOW = `${DAY} Both ends are included; at most ${MAX_WINDOW_DAYS} days.`;
const IDS = `The videos’ ids, from learningVideosTable: 1 to ${MANAGE_MAX_IDS}, each once.`;
const SEARCH = 'Part of a name or an email; the match is plain text, not a pattern.';
const VIDEO_LINK = 'The public https link of the video file: the public_url uploads_upload_file answers with. Never an upload_url or a /mnt/data path.';
const PICTURE_LINK = 'The public https link of the picture: the public_url uploads_upload_file answers with.';
const DAYS = `How many days back the figures look: ${DASHBOARD_DAYS_MIN} to ${DASHBOARD_DAYS_MAX}; left out, 30.`;

export const LEARNING_DOCS: FieldDocs = {
  'QUERY:myLearningDashboard': {
    summary:
      'The signed-in staff member’s own learning: videos completed and in progress (a video in English and Hindi counts once), hours watched, the study-day streak, each portal and playlist, what to continue and what was finished lately. Only for staff; never shows anyone else.',
    args: {
      days: { text: DAYS, minimum: DASHBOARD_DAYS_MIN, maximum: DASHBOARD_DAYS_MAX },
      language: 'The preferred language, en or hi: it decides each video’s recording and each playlist’s name. Left out, English.',
    },
  },
  'QUERY:learningUserReport': {
    summary:
      'One person’s learning over a period, for a Learning manager or Super Admin: study days, hours, the longest stretch without studying and whether they studied continuously, every video played with the flags it earned (skipped_ahead, sped_through, mostly_hidden, mostly_muted, manual_tick, too_quick) and one plain sentence. Use it to answer “did X study continuously yesterday?” (from and to the same day) or “did X skip ahead?”. Figures and facts only: never call it a score or accuse anyone; the flags say what the player saw.',
    args: {
      user_id: PERSON,
      from: WINDOW,
      to: WINDOW,
      portal: PORTAL,
    },
  },
  'QUERY:learningTeamOverview': {
    summary:
      'Every staff member’s learning over a period, one row per person, for a Learning manager or Super Admin: the share of videos completed, hours, study days, the current streak, the last day of study and the integrity flags. Paged by name.',
    args: {
      portal: `${PORTAL} Left out here: every staff portal.`,
      from: WINDOW,
      to: WINDOW,
      search: SEARCH,
      page: { text: 'Page number, from 1.', minimum: 1 },
      page_size: { text: `Rows per page, 1 to ${TEAM_MAX_PAGE_SIZE}. Left out, 25.`, minimum: 1, maximum: TEAM_MAX_PAGE_SIZE },
    },
  },
  'QUERY:learningColleagues': {
    summary:
      'How the signed-in staff member is doing next to the colleagues who watch the same portal: each person’s share of videos completed, hours, study days and streak, ranked best first (the same share and hours share a rank), with the team’s average and median and the person’s own place. Open to any staff member for the portals they work in; never shows skip, speed or integrity figures.',
    args: {
      portal: `${PORTAL} A portal the person does not work in is refused.`,
      days: { text: DAYS, minimum: DASHBOARD_DAYS_MIN, maximum: DASHBOARD_DAYS_MAX },
      search: SEARCH,
      page: { text: 'Page number, from 1.', minimum: 1 },
      page_size: { text: `Rows per page, 1 to ${COLLEAGUE_MAX_PAGE_SIZE}. Left out, 20.`, minimum: 1, maximum: COLLEAGUE_MAX_PAGE_SIZE },
    },
  },
  'MUTATION:setLearningCompleted': {
    summary:
      'Ticks a video as watched, or takes the tick back. A tick is a claim, and it shows in the person’s report as ticked by hand; a video completed by watching it cannot be un-ticked. Needs the user’s yes first, and only for the signed-in person’s own progress.',
    args: {
      tutorial_id: 'The Learning video’s id, from staffLearnings.',
      completed: 'true ticks it as done, false takes a tick back.',
    },
  },
  'QUERY:staffLearningPlaylists': {
    summary:
      'One portal’s playlists in play order, each with its videos (a video in English and Hindi counts once), how many the signed-in person completed and started, its length and the video it starts with. The videos filed under no playlist come as one entry with the slug "unfiled". Staff of that portal only.',
    args: { portal: PORTAL_NAME, language: 'The preferred language, en or hi: it decides the recording and the playlist name shown. Left out, English.' },
  },
  'QUERY:staffLearningLink': {
    summary:
      'Where a video opens in the Learning console: its portal, its playlist and the playlist’s URL slug, and the recording to play. Answers null when the video does not exist or the signed-in person may not watch it. Staff only.',
    args: { tutorial_id: 'The id of any recording of the video, from staffLearnings.', language: 'The preferred language, en or hi. Left out, English.' },
  },
  'QUERY:learningVideo': {
    summary:
      'One recording of the Learning library with its status, length, size, plays, views, completions, likes and comments, and everything needed to edit it. Null when there is none the signed-in person can see. For Learning managers, Support and Website seats.',
    args: { tutorial_id: 'The recording’s id, from learningVideosTable or staffLearnings.' },
  },
  'QUERY:learningVideosTable': {
    summary:
      'The Learning library, one row per recording (a video in English and in Hindi is two rows sharing a pair key), with its status, length, size, plays, views, completions, likes and comments, and totals over everything the filter holds. The Learning manager sees the recordings filed under a portal; Support and Website see every recording. editable says whether the signed-in person may change a row.',
    args: {
      query: tableText(LIBRARY_TABLE, 'the title, the description, the topic, the playlist and the pair key'),
      portal: PORTAL,
      status: 'Only the recordings with this status. Left out: every status.',
    },
  },
  'MUTATION:setLearningVideosStatus': {
    summary: `Publishes or unpublishes up to ${MANAGE_MAX_IDS} recordings at once; all or nothing, so one unknown id or one the person may not change refuses the lot. Answers how many actually changed. Needs the user’s yes first. A Learning manager changes staff-only videos only.`,
    args: { ids: IDS, 'ids[]': 'A recording’s id.', status: 'PUBLISHED shows them to the people who may watch them; DRAFT hides them.' },
  },
  'MUTATION:createTutorial': {
    summary:
      'Adds a video to the Learning library. Put the file up first with uploads_upload_file and pass the public_url it answers with as video_url (and a picture as thumbnail_url); a local path or an upload_url is refused. A video in English and in Hindi is two recordings that share one pair_key: send input.pair_with with the other recording’s id to pair them. Lower-quality copies go in renditions. A Learning manager adds staff-only videos under a portal; the seats that manage all tutorials may also add member videos.',
    args: { 'input.video_url': VIDEO_LINK, 'input.thumbnail_url': PICTURE_LINK },
  },
  'MUTATION:updateTutorial': {
    summary:
      'Changes a video of the Learning library; what is left out keeps its stored value. A new video_url comes from uploads_upload_file (its public_url) and clears the old lower-quality copies unless renditions come with it. input.pair_with pairs it with the recording of the same video in the other language. A Learning manager changes staff-only videos only.',
    args: { 'input.video_url': VIDEO_LINK, 'input.thumbnail_url': PICTURE_LINK },
  },
  'MUTATION:deleteTutorial': {
    summary:
      'Deletes a video of the Learning library together with the uploaded files only it uses (its video, picture, lower-quality copies and audio versions); a file another video also uses stays. People’s progress on it is kept for their reports. Needs the user’s yes first.',
    args: { tutorial_id: 'The video’s id, from learningVideosTable.' },
  },
  'MUTATION:reorderLearningPlaylist': {
    summary:
      'Puts one portal playlist in the order given: the first id plays first. Recordings of the playlist left out follow in their old order. Every id must already be in that playlist, and the person must be able to change every recording of it.',
    args: {
      portal: PORTAL_NAME,
      playlist: 'The playlist’s name exactly as the library shows it.',
      ids: `The playlist’s recordings in the order to play, from learningVideosTable: 1 to ${MANAGE_MAX_IDS}, each once.`,
      'ids[]': 'A recording’s id.',
    },
  },
};
