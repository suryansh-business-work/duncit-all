/**
 * Who viewed a pod — the list behind its view count (hits).
 *
 * Signed-in viewers are people with a name (or a handle, or an account since
 * deleted); every view made without signing in shares ONE "Anonymous" row; and
 * views counted before viewers were recorded are a number, never invented
 * people. Each portal reads the list through its own gated operation.
 */
import type { MockedResponse } from '@apollo/client/testing';
import { fireEvent, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { PUBLIC_APP_SETTINGS } from '@duncit/app-settings';

import PodViewersDialog from '../src/PodViewers/PodViewersDialog';
import PodViewsValue from '../src/PodViewers/PodViewsValue';
import { POD_VIEWERS } from '../src/queries';
import { CLUB_ADMIN_POD_VIEWERS } from '../src/queries.club-admin';
import { REGION_POD_VIEWERS } from '../src/queries.regional';
import { mountSection, settle } from './harness';
import type { DocumentNode } from 'graphql';

const POD = 'pod-doc-1';

const settings: MockedResponse = {
  request: { query: PUBLIC_APP_SETTINGS },
  result: {
    data: {
      publicAppSettings: {
        __typename: 'PublicAppSettings',
        date_format: 'yyyy-MM-dd',
        time_format: 'HH:mm',
        time_zone: null,
        time_source: null,
        custom_time: null,
        custom_time_set_at: null,
        server_time: null,
        min_signup_age: null,
        draft_retention_days: null,
        happening_nearby_days: null,
      },
    },
  },
};

const row = (over: Record<string, unknown>) => ({
  __typename: 'PodViewer',
  user_id: 'u-1',
  name: 'Priya Menon',
  username: 'priya',
  photo: null,
  anonymous: false,
  views: 3,
  first_viewed_at: '2026-12-01T09:30:00.000Z',
  last_viewed_at: '2026-12-10T09:30:00.000Z',
  ...over,
});

const page = (over: Record<string, unknown> = {}) => ({
  __typename: 'PodViewersPage',
  total_views: 12,
  signed_in_views: 6,
  anonymous_views: 4,
  untracked_views: 2,
  viewers: 3,
  total_rows: 4,
  page: 1,
  page_size: 25,
  rows: [
    row({}),
    row({ user_id: 'u-2', name: null, username: 'ravi_k', views: 2 }),
    row({ user_id: 'u-3', name: null, username: null, views: 1 }),
    row({ user_id: null, name: null, username: null, anonymous: true, views: 4 }),
  ],
  ...over,
});

const viewersMock = (query: DocumentNode, data: unknown, pageNo = 1): MockedResponse => ({
  request: { query, variables: { id: POD, page: pageNo, pageSize: 25 } },
  result: { data: { podViewers: data } },
});

const openDialog = (mocks: MockedResponse[], scope?: 'ADMIN' | 'CLUB_ADMIN' | 'REGIONAL', onClose = vi.fn()) =>
  mountSection(<PodViewersDialog podDocId={POD} podTitle="Sunday Social Meetup" open onClose={onClose} />, [settings, ...mocks], scope);

describe('PodViewersDialog', () => {
  it('names each viewer, shows every anonymous view on one row, and counts the unrecorded ones', async () => {
    openDialog([viewersMock(POD_VIEWERS, page())]);
    expect(screen.getByRole('progressbar')).toBeInTheDocument();
    await settle();
    // The rows read the admin's date format once they mount.
    await settle();

    expect(screen.getByRole('dialog', { name: 'Who viewed Sunday Social Meetup' })).toBeInTheDocument();
    const summary = screen.getByTestId('pod-viewers-summary');
    expect(within(summary).getByText('12 views')).toBeInTheDocument();
    expect(within(summary).getByText('3 signed-in people')).toBeInTheDocument();
    expect(within(summary).getByText('4 anonymous views')).toBeInTheDocument();
    expect(within(summary).getByText('2 earlier views with no record of who')).toBeInTheDocument();

    expect(within(screen.getByTestId('pod-viewer-u-1')).getByText('Priya Menon')).toBeInTheDocument();
    expect(screen.getByTestId('pod-viewer-u-1')).toHaveTextContent(/Viewed 3× · Last viewed 2026-12-10 \d\d:\d\d/);
    expect(within(screen.getByTestId('pod-viewer-u-2')).getByText('@ravi_k')).toBeInTheDocument();
    expect(within(screen.getByTestId('pod-viewer-u-3')).getByText('Deleted account')).toBeInTheDocument();
    const anonymous = screen.getByTestId('pod-viewer-anonymous');
    expect(within(anonymous).getByText('Anonymous (not signed in)')).toBeInTheDocument();
    expect(anonymous).toHaveTextContent('Viewed 4×');
    // One page of rows: no pager.
    expect(screen.queryByRole('navigation')).not.toBeInTheDocument();
  });

  it('says nobody opened it yet, without an "earlier views" chip when every view is accounted for', async () => {
    openDialog([viewersMock(POD_VIEWERS, page({ total_views: 0, signed_in_views: 0, anonymous_views: 0, untracked_views: 0, viewers: 0, total_rows: 0, rows: [] }))]);
    await settle();

    expect(screen.getByTestId('pod-viewers-empty')).toHaveTextContent('Nobody has opened this pod since viewers started being recorded.');
    expect(screen.queryByText(/earlier views/)).not.toBeInTheDocument();
  });

  it('shows the failure with a retry that reads the list again', async () => {
    openDialog([
      { request: { query: POD_VIEWERS, variables: { id: POD, page: 1, pageSize: 25 } }, error: new Error('down') },
      viewersMock(POD_VIEWERS, page()),
    ]);
    await settle();

    expect(screen.getByText('Could not load who viewed this pod.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    await settle();
    expect(screen.getByText('Priya Menon')).toBeInTheDocument();
  });

  it('pages through a long list', async () => {
    const second = page({ page: 2, total_rows: 30, rows: [row({ user_id: 'u-26', name: 'Page Two Person' })] });
    openDialog([viewersMock(POD_VIEWERS, page({ total_rows: 30 })), viewersMock(POD_VIEWERS, second, 2)]);
    await settle();

    fireEvent.click(screen.getByRole('button', { name: 'Go to page 2' }));
    await settle();
    expect(screen.getByText('Page Two Person')).toBeInTheDocument();
  });

  it.each([
    ['CLUB_ADMIN', CLUB_ADMIN_POD_VIEWERS],
    ['REGIONAL', REGION_POD_VIEWERS],
  ] as const)('reads the list through the %s scope\'s own gated operation', async (scope, query) => {
    openDialog([viewersMock(query, page())], scope);
    await settle();
    expect(screen.getByText('Priya Menon')).toBeInTheDocument();
  });

  it('closes from its Close button', async () => {
    const onClose = vi.fn();
    openDialog([viewersMock(POD_VIEWERS, page())], 'ADMIN', onClose);
    await settle();
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('falls back to a generic title for a pod with no title', () => {
    mountSection(<PodViewersDialog podDocId={POD} podTitle={null} open onClose={vi.fn()} />, [settings, viewersMock(POD_VIEWERS, page())]);
    expect(screen.getByRole('dialog', { name: 'Who viewed this pod' })).toBeInTheDocument();
  });
});

describe('PodViewsValue', () => {
  it('opens the viewer list from the count and closes it again', async () => {
    mountSection(<PodViewsValue podDocId={POD} podTitle="Sunday Social Meetup" views={12} />, [settings, viewersMock(POD_VIEWERS, page())]);

    const open = screen.getByRole('button', { name: '12 · See who viewed this pod' });
    expect(open).toHaveTextContent('12 · See who');
    expect(screen.queryByTestId('pod-viewers-dialog')).not.toBeInTheDocument();

    fireEvent.click(open);
    await settle();
    expect(screen.getByText('Priya Menon')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    await settle();
    expect(screen.queryByTestId('pod-viewers-dialog')).not.toBeInTheDocument();
  });

  it('is a bare number when nobody opened the pod or it has no id yet', () => {
    mountSection(
      <>
        <PodViewsValue podDocId={POD} views={0} />
        <PodViewsValue podDocId={null} views={7} />
        <PodViewsValue podDocId={POD} views={null} compact />
      </>,
    );
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
    expect(screen.getByText('7')).toBeInTheDocument();
    expect(screen.getAllByText('0')).toHaveLength(2);
  });

  it('shows just the eye and the number in a table cell', () => {
    mountSection(<PodViewsValue podDocId={POD} views={42} compact />);
    const open = screen.getByTestId(`pod-views-open-${POD}`);
    expect(open).toHaveTextContent(/^42$/);
    expect(open).toHaveAccessibleName('42 · See who viewed this pod');
  });
});
