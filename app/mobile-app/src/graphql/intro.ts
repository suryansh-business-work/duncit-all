import { gql } from '@/generated/graphql';

/**
 * The first-visit slider's pictures (Admin > Login Pages). Public — nobody has a
 * session yet — and its own query, so an older server that does not know it only
 * costs the pictures.
 */
export const MemberIntroSlidesDocument = gql(`
  query MobileMemberIntroSlides {
    memberIntroSlides
  }
`);
