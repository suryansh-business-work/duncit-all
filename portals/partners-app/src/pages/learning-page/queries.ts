import { gql } from '@apollo/client';
import type { LearningVideo, LearningVideoPage } from '@duncit/shell';

/**
 * One studio's published Learnings (server name: tutorials), narrowed to the
 * duncit.com/apps id the studio is listed under. Only what the playlist and
 * the player draw.
 */
export const PARTNER_LEARNINGS = gql`
  query PartnerLearnings($app: String, $page: Int, $page_size: Int) {
    tutorials(app: $app, page: $page, page_size: $page_size) {
      rows {
        id
        title
        description
        language
        video_url
        thumbnail_url
        duration_sec
        watched_by_me
        audio_versions {
          language
          video_url
        }
      }
      page
      has_more
    }
  }
`;

export interface PartnerLearningsData {
  tutorials: LearningVideoPage<LearningVideo>;
}
