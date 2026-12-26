import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { GraphQLError } from 'graphql';
import { allFallbackEntries, createTranslator } from '@duncit/app-settings';
import { renderWithProviders } from '../testkit';
import { __setTableRows } from './table-mock';
import { boost, boostablePost, setup } from './boosts.fixtures';

vi.mock('@duncit/table', () => import('./table-mock'));
vi.mock('@duncit/app-settings', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/app-settings')>()),
  useDateFormat: () => ({ formatDateTime: (d: Date | string) => `fmt:${String(d)}` }),
}));
const dialogsMock = vi.hoisted(() => ({ notifySuccess: vi.fn() }));
vi.mock('@duncit/dialogs', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/dialogs')>()),
  notifySuccess: dialogsMock.notifySuccess,
}));
// The form has its own spec; here only what the dialog does with its answer matters.
vi.mock('../../src/forms/boost-post', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../src/forms/boost-post')>();
  return {
    ...actual,
    BoostPostForm: ({ onSubmit }: { onSubmit: (values: object) => void }) => (
      <button type="button" onClick={() => onSubmit({ ...actual.boostInitialValues(200), post: 'acc1|m1' })}>
        send-form
      </button>
    ),
  };
});

import BoostsPage from '../../src/pages/boosts-page/BoostsPage';
import NewBoostDialog from '../../src/pages/boosts-page/NewBoostDialog';
import BoostDetailDialog from '../../src/pages/boosts-page/BoostDetailDialog';
import BoostResult from '../../src/pages/boosts-page/BoostResult';
import { getBoostColumns } from '../../src/pages/boosts-page/columns';
import { noteText } from '../../src/pages/boosts-page/labels';
import {
  CREATE_SOCIAL_BOOST,
  PAUSE_SOCIAL_BOOST,
  SOCIAL_BOOST,
  SOCIAL_BOOSTABLE_POSTS,
  SOCIAL_BOOST_SETUP,
  START_SOCIAL_BOOST,
} from '../../src/pages/boosts-page/queries';

const { t } = createTranslator({ locale: 'en-IN', fallback: allFallbackEntries() });

const setupMock = (over = {}) => ({
  request: { query: SOCIAL_BOOST_SETUP },
  result: { data: { socialBoostSetup: setup(over) } },
  maxUsageCount: 5,
});
const postsMock = (result: object = { data: { socialBoostablePosts: [boostablePost()] } }) => ({
  request: { query: SOCIAL_BOOSTABLE_POSTS },
  result,
});
const boostMock = (over = {}, refresh = false) => ({
  request: { query: SOCIAL_BOOST, variables: { id: 'b1', refresh } },
  result: { data: { socialBoost: boost(over) } },
  maxUsageCount: 3,
});
const switched = (status: string) => ({ __typename: 'SocialBoost', id: 'b1', status });
const createRequest = (seen: string[]) => ({
  query: CREATE_SOCIAL_BOOST,
  variables: (variables: Record<string, any>) => {
    seen.push(variables.input.request_id);
    return true;
  },
});

beforeEach(() => {
  __setTableRows([]);
  dialogsMock.notifySuccess.mockClear();
});

describe('boost columns and labels', () => {
  const columns = getBoostColumns((d) => d.toISOString(), t);
  const value = (field: string, row = boost()) => columns.find((c) => c.field === field)?.valueGetter?.(row);

  it('reads each column from the row', () => {
    expect(value('caption')).toBe('Earn with Duncit');
    expect(value('caption', boost({ caption: '' }))).toBe('duncit._');
    expect(value('status')).toBe('PAUSED');
    expect(value('verdict')).toBe('NOT_STARTED');
    expect(value('goal')).toBe('More people see the post');
    expect(value('daily_budget')).toBe('₹150');
    expect(value('spend', boost({ spend: 12.5 }))).toBe('₹12.50');
    expect(value('reach', boost({ reach: 1200 }))).toBe('1,200');
    expect(value('link_clicks', boost({ link_clicks: 7 }))).toBe('7');
  });

  it('words the server’s codes, and shows an unknown one as it came', () => {
    expect(noteText(t, 'reason', { code: 'CLICK_COST_GOOD', value: '₹2' })).toBe('Each tap costs little (₹2).');
    expect(noteText(t, 'next', { code: 'BEST_AUDIENCE', value: 'women 25-34' })).toBe('Best group so far: women 25-34.');
    expect(noteText(t, 'next', { code: 'SOMETHING_NEW', value: '' })).toBe('SOMETHING_NEW');
  });
});

describe('boost result', () => {
  it('shows the figures, why, what next and who answered', () => {
    renderWithProviders(
      <BoostResult
        boost={boost({
          spend: 100,
          reach: 2000,
          impressions: 3000,
          link_clicks: 40,
          frequency: 1.5,
          verdict: 'GOOD',
          reasons: [{ code: 'CTR_GOOD', value: '1.3' }],
          suggestions: [{ code: 'KEEP_RUNNING', value: '' }],
          segments: [{ kind: 'AUDIENCE', label: 'female 25-34', spend: 60, reach: 1200, link_clicks: 30 }],
        })}
      />
    );
    expect(screen.getByText('Good')).toBeInTheDocument();
    expect(screen.getByText('1.5')).toBeInTheDocument();
    expect(screen.getByText('Many people tap the link (1.3% of views).')).toBeInTheDocument();
    expect(screen.getByText('This works. Keep it running, or boost it again.')).toBeInTheDocument();
    expect(screen.getByText('female 25-34')).toBeInTheDocument();
    expect(screen.getByText('1,200 reached · 30 taps · ₹60.00 spent')).toBeInTheDocument();
    expect(screen.queryByText('By place on Instagram')).not.toBeInTheDocument();
  });

  it('leaves out what there is nothing to say about', () => {
    renderWithProviders(<BoostResult boost={boost()} />);
    expect(screen.getByText('Not started')).toBeInTheDocument();
    expect(screen.queryByText('Why')).not.toBeInTheDocument();
    expect(screen.queryByText('What to do next')).not.toBeInTheDocument();
  });
});

const renderNew = (mocks: any[]) => {
  const handlers = { onClose: vi.fn(), onCreated: vi.fn(), onFailed: vi.fn() };
  renderWithProviders(<NewBoostDialog setup={setup()} {...handlers} />, { mocks });
  return handlers;
};

describe('new boost dialog', () => {
  it('makes a paused ad and hands back its id', async () => {
    const seen: string[] = [];
    const handlers = renderNew([
      postsMock(),
      { request: createRequest(seen), result: { data: { createSocialBoost: switched('PAUSED') } } },
    ]);
    fireEvent.click(await screen.findByText('send-form'));
    await waitFor(() => expect(handlers.onCreated).toHaveBeenCalledWith('b1'));
    expect(dialogsMock.notifySuccess).toHaveBeenCalledWith('The ad is ready and paused. Check it, then start it.');
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(handlers.onClose).toHaveBeenCalled();
  });

  it('asks again with the same key when no answer came, and a new one after a refusal', async () => {
    const seen: string[] = [];
    const handlers = renderNew([
      postsMock(),
      { request: createRequest(seen), error: new Error('Network down') },
      { request: createRequest(seen), result: { errors: [new GraphQLError('Meta said no')] } },
      { request: createRequest(seen), result: { data: { createSocialBoost: switched('PAUSED') } } },
    ]);
    const send = await screen.findByText('send-form');
    fireEvent.click(send);
    expect(await screen.findByText('Network down')).toBeInTheDocument();
    fireEvent.click(send);
    expect(await screen.findByText('Meta said no')).toBeInTheDocument();
    fireEvent.click(send);
    await waitFor(() => expect(handlers.onCreated).toHaveBeenCalled());
    expect(seen[1]).toBe(seen[0]);
    expect(seen[2]).not.toBe(seen[1]);
    expect(handlers.onFailed).toHaveBeenCalledTimes(2);
  });

  it('says when there is nothing to boost, or the posts did not load', async () => {
    renderNew([postsMock({ data: { socialBoostablePosts: [] } })]);
    expect(await screen.findByText('There is no published Instagram post to boost yet.')).toBeInTheDocument();
  });

  it('shows why the posts did not load', async () => {
    renderNew([postsMock({ errors: [new GraphQLError('Not allowed')] })]);
    expect(await screen.findByText('Not allowed')).toBeInTheDocument();
  });
});

const renderDetail = (mocks: any[]) => {
  const handlers = { onClose: vi.fn(), onChanged: vi.fn() };
  renderWithProviders(<BoostDetailDialog id="b1" {...handlers} />, { mocks });
  return handlers;
};

const startButton = () => screen.findByRole('button', { name: 'Start and pay' });
const confirm = async () => {
  fireEvent.click(await startButton());
  const dialog = await screen.findByRole('dialog', { name: 'Start this boost?' });
  expect(within(dialog).getByText(/₹450 will be charged to your Meta ad account over 3 days/)).toBeInTheDocument();
  fireEvent.click(within(dialog).getByRole('button', { name: 'Start and pay' }));
};

describe('boost details', () => {
  it('starts only after the amount is confirmed', async () => {
    const handlers = renderDetail([
      boostMock(),
      { request: { query: START_SOCIAL_BOOST, variables: { id: 'b1' } }, result: { data: { startSocialBoost: switched('ACTIVE') } } },
    ]);
    await confirm();
    await waitFor(() => expect(handlers.onChanged).toHaveBeenCalled());
    expect(dialogsMock.notifySuccess).toHaveBeenCalledWith('The boost is on. Meta reviews a new ad before showing it.');
  });

  it('can be left unstarted, and says why a start was refused', async () => {
    const handlers = renderDetail([
      boostMock(),
      { request: { query: START_SOCIAL_BOOST, variables: { id: 'b1' } }, result: { errors: [new GraphQLError('Over the daily limit')] } },
    ]);
    fireEvent.click(await startButton());
    fireEvent.click(await screen.findByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByText('Start this boost?')).not.toBeInTheDocument());
    await confirm();
    expect(await screen.findByText('Over the daily limit')).toBeInTheDocument();
    expect(dialogsMock.notifySuccess).not.toHaveBeenCalled();
    expect(handlers.onChanged).toHaveBeenCalled();
  });

  it.each(['ACTIVE', 'STARTING'] as const)('pauses a boost that is %s', async (status) => {
    const handlers = renderDetail([
      boostMock({ status, permalink: '', caption: '' }),
      { request: { query: PAUSE_SOCIAL_BOOST, variables: { id: 'b1' } }, result: { data: { pauseSocialBoost: switched('PAUSED') } } },
    ]);
    fireEvent.click(await screen.findByRole('button', { name: 'Pause' }));
    await waitFor(() => expect(handlers.onChanged).toHaveBeenCalled());
    expect(dialogsMock.notifySuccess).toHaveBeenCalledWith('The boost is paused. Nothing more is spent.');
    expect(screen.queryByRole('link', { name: 'Open the post' })).not.toBeInTheDocument();
  });

  it('shows what went wrong, when the figures are from, and reads them again when asked', async () => {
    const handlers = renderDetail([
      boostMock({ status: 'ENDED', error: 'Ad was refused', read_error: 'Rate limit', read_at: '2026-12-26T12:00:00.000Z' }),
      boostMock({ status: 'ENDED', reach: 321 }, true),
    ]);
    expect(await screen.findByText('Ad was refused')).toBeInTheDocument();
    expect(screen.getByText('The figures could not be updated: Rate limit')).toBeInTheDocument();
    expect(screen.getByText('Figures from fmt:2026-12-26T12:00:00.000Z')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Open the post' })).toHaveAttribute('href', 'https://www.instagram.com/p/abc/');
    fireEvent.click(screen.getByRole('button', { name: 'Get latest figures' }));
    expect(await screen.findByText('321')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(handlers.onClose).toHaveBeenCalled();
  });

  it('shows why a boost could not be read', async () => {
    renderDetail([
      { request: { query: SOCIAL_BOOST, variables: { id: 'b1', refresh: false } }, result: { errors: [new GraphQLError('No such boost')] } },
    ]);
    expect(await screen.findByText('No such boost')).toBeInTheDocument();
  });
});

describe('boosted posts page', () => {
  const button = () => screen.getByRole('button', { name: 'Boost a post' });

  it('lists boosts, shows the daily limit and opens one', async () => {
    __setTableRows([boost()]);
    renderWithProviders(<BoostsPage />, { mocks: [setupMock({ committed: 150 }), boostMock()] });
    expect(await screen.findByText('Running boosts use ₹150 of the ₹200 daily limit.')).toBeInTheDocument();
    expect(button()).toBeEnabled();
    fireEvent.click(await screen.findByRole('button', { name: 'rowclick-0' }));
    expect(await screen.findByText('Boost details')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(screen.queryByText('Boost details')).not.toBeInTheDocument());
  });

  it('opens a new boost, then its details once made', async () => {
    renderWithProviders(<BoostsPage />, {
      mocks: [
        setupMock(),
        postsMock(),
        postsMock(),
        { request: createRequest([]), result: { data: { createSocialBoost: switched('PAUSED') } } },
        boostMock(),
      ],
    });
    await waitFor(() => expect(button()).toBeEnabled());
    fireEvent.click(button());
    fireEvent.click(await screen.findByRole('button', { name: 'Close' }));
    await waitFor(() => expect(screen.queryByText('send-form')).not.toBeInTheDocument());
    fireEvent.click(button());
    fireEvent.click(await screen.findByText('send-form'));
    expect(await screen.findByText('Boost details')).toBeInTheDocument();
  });

  it('says what is missing before anything can be boosted', async () => {
    renderWithProviders(<BoostsPage />, { mocks: [setupMock({ configured: false, has_account: false })] });
    expect(await screen.findByText(/Boosting is not set up yet/)).toBeInTheDocument();
    expect(screen.getByText(/Connect an Instagram account/)).toBeInTheDocument();
    expect(button()).toBeDisabled();
  });

  it('passes on what Meta answered about the ad account', async () => {
    renderWithProviders(<BoostsPage />, { mocks: [setupMock({ error: 'Token expired' })] });
    expect(await screen.findByText('Meta answered: Token expired')).toBeInTheDocument();
    expect(button()).toBeDisabled();
  });

  it('shows why the set-up could not be read', async () => {
    renderWithProviders(<BoostsPage />, {
      mocks: [{ request: { query: SOCIAL_BOOST_SETUP }, result: { errors: [new GraphQLError('Not allowed')] } }],
    });
    expect(await screen.findByText('Not allowed')).toBeInTheDocument();
  });
});
