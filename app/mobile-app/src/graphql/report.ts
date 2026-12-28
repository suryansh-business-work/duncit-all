import gql from 'graphql-tag';
import {
  BLOCK_USER_SDL,
  MY_OPEN_REPORT_SDL,
  REPORT_CATEGORIES_SDL,
  REPORT_CHAT_MESSAGE_SDL,
  REPORT_GIG_SDL,
  REPORT_TUTORIAL_SDL,
  REPORT_POST_SDL,
  REPORT_PROFILE_SDL,
  UNBLOCK_USER_SDL,
} from '@duncit/utils';

/**
 * The report and block operations. Their source is single-sourced from
 * @duncit/utils so mWeb and this app send exactly the same documents (rule 27).
 */

/** The reasons the report sheet offers, as Legal has arranged them. */
export const ReportCategoriesDocument = gql(REPORT_CATEGORIES_SDL);

/** The viewer's own still-open report on the thing, or null. */
export const MyOpenReportDocument = gql(MY_OPEN_REPORT_SDL);

/** Flag a post or a story for the Legal team. Open to any signed-in viewer. */
export const ReportPostDocument = gql(REPORT_POST_SDL);

/** Flag a member's profile for the Legal team. */
export const ReportProfileDocument = gql(REPORT_PROFILE_SDL);

/** Flag a line in a pod's or club's chat for the Legal team. */
export const ReportChatMessageDocument = gql(REPORT_CHAT_MESSAGE_SDL);

/** Flag a Learnings video for the Legal team. */
export const ReportTutorialDocument = gql(REPORT_TUTORIAL_SDL);

/** Flag a gig for the Legal team. */
export const ReportGigDocument = gql(REPORT_GIG_SDL);

/** Block / unblock a member from their profile. */
export const BlockUserDocument = gql(BLOCK_USER_SDL);
export const UnblockUserDocument = gql(UNBLOCK_USER_SDL);
