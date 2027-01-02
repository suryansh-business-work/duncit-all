import { renderHook, waitFor } from '@testing-library/react';
import { MockedProvider } from '@apollo/client/testing/react';
import type { ReactNode } from 'react';
import { describe, expect, it } from 'vitest';
import { HEADER_STATIC } from '../../../components/app-header/queries';
import { HOME_LIVE, HOME_STATIC } from '../queries';
import { useHomeData } from '../useHomeData';

const HOUR = 60 * 60 * 1000;
const inHours = (n: number) => new Date(Date.now() + n * HOUR).toISOString();

const category = (id: string, name: string, level: string, parent: string | null, mine: boolean) => ({
  __typename: 'Category',
  id,
  name,
  slug: id,
  icon: null,
  level,
  parent_id: parent,
  is_active: true,
  matches_interests: mine,
  icon_layout_mweb: null,
});

const pod = (id: string, clubId: string, starts: number, mine: boolean, ends: number | null = null) => ({
  __typename: 'Pod',
  id,
  club_id: clubId,
  pod_date_time: inHours(starts),
  pod_end_date_time: ends === null ? null : inHours(ends),
  pod_type: 'FREE',
  pod_amount: 0,
  matches_interests: mine,
});

const STATIC = {
  categories: [
    category('s1', 'Sports', 'SUPER', null, false),
    category('arts', 'Arts', 'CATEGORY', 's1', false),
    category('music', 'Music', 'CATEGORY', 's1', true),
    category('blues', 'Blues', 'SUB', 'music', false),
    category('jazz', 'Jazz', 'SUB', 'music', true),
  ],
  clubs: [
    { __typename: 'Club', id: 'c1', category_id: 'arts', super_category_id: 's1', matches_interests: false },
    { __typename: 'Club', id: 'c2', category_id: 'jazz', super_category_id: 's1', matches_interests: true },
  ],
};

const LIVE = {
  pods: [
    pod('soon', 'c1', 2, false),
    pod('mine-later', 'c2', 30, true),
    pod('mine-soon', 'c2', 20, true),
    pod('running', 'c1', -2, false, 5),
    pod('mine-running', 'c2', -1, true, 5),
  ],
  stories: [],
};

const mocks = [
  { request: { query: HEADER_STATIC }, result: { data: { branding: { home_show_all_vibe_categories: true }, superCategories: [], locations: [], activePodLocationIds: [] } } },
  { request: { query: HOME_STATIC }, result: { data: STATIC } },
  { request: { query: HOME_LIVE, variables: { podFilter: { location_id: 'loc1', zone_name: undefined, is_active: true } } }, result: { data: LIVE } },
];

const wrapper = ({ children }: { children: ReactNode }) => (
  <MockedProvider mockLinkDefaultOptions={{ delay: 0 }} mocks={mocks}>
    {children}
  </MockedProvider>
);

const ids = (list: { id: string }[]) => list.map((item) => item.id);

describe('useHomeData with sign-up interests', () => {
  it('leads the rails and the category tiles with the viewer picks', async () => {
    const { result } = renderHook(
      () =>
        useHomeData({
          superCategorySlug: '',
          locationId: 'loc1',
          zoneName: '',
          categoryId: '',
          priceFilter: 'ALL',
          dateFilter: 'ALL',
          sortBy: 'DATE_ASC',
        }),
      { wrapper },
    );
    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(ids(result.current.nearbyPods)).toEqual(['mine-soon', 'mine-later', 'soon']);
    expect(ids(result.current.featuredPods)).toEqual(['mine-soon', 'mine-later', 'soon']);
    expect(ids(result.current.ongoingPods)).toEqual(['mine-running', 'running']);
    expect(ids(result.current.vibeCategories)).toEqual(['music', 'arts']);
    expect(ids(result.current.vibeCategories[0].subs)).toEqual(['jazz', 'blues']);
  });
});
