import { vi } from 'vitest';
import type { MockedResponse } from '@apollo/client/testing';
import { SOCIAL_POST_INSIGHTS, type PostKind, type SocialPostInsight } from '../../src/pages/social-accounts-page/post-insights/queries';
import { NO_SAVES, figure, noFigure } from './social-campaigns.mock';

/** What Instagram says of a post: three figures, one it was not allowed to give and one it never counts. */
export const makePostInsight = (over: Partial<SocialPostInsight> = {}): SocialPostInsight => ({
  account_id: 'ig1',
  account_name: 'Duncit India',
  platform: 'INSTAGRAM',
  synced_post_id: null,
  deleted_at: null,
  read_at: '2026-09-14T08:00:00.000Z',
  read_error: '',
  engagement_rate: 4.2,
  figures: [
    figure('VIEWS', 12400),
    figure('REACH', 9000),
    figure('AVG_WATCH_S', 8),
    noFigure('SAVES', 'MISSING_PERMISSION', NO_SAVES),
    noFigure('POST_CLICKS', 'NOT_SUPPORTED', 'Instagram does not count this here.'),
  ],
  ...over,
});

const gqlPostInsight = ({ figures, ...insight }: SocialPostInsight) => ({
  __typename: 'SocialPostInsights',
  ...insight,
  figures: figures.map((one) => ({ __typename: 'SocialCampaignFigure', ...one })),
});

interface Asked {
  kind: PostKind;
  id: string;
  refresh?: boolean;
}

/** One answer to exactly these variables; `result` says whether it was asked for. */
export function postInsightsMock(variables: Asked, insights: SocialPostInsight[]): MockedResponse & { result: () => unknown } {
  const result = vi.fn(() => ({ data: { socialPostInsights: insights.map(gqlPostInsight) } }));
  return { request: { query: SOCIAL_POST_INSIGHTS, variables }, result };
}
