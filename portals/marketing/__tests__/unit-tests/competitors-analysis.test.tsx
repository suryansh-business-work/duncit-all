import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { MockedResponse } from '@apollo/client/testing';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { renderWithProviders } from '../testkit';
import { businessesMock, compareMock, comparisonMock, makeAnalysis, makeBusiness, makeComparison, makePoint, makeRanked, OWN_RANKED, scoresOf, seeTours, type Asked } from '../mocks/competitors.mock';

vi.mock('@duncit/table', async () => (await import('../mocks/competitors.mock')).competitorTable());
const dates = vi.hoisted(() => ({ formatDateTime: (date: Date | string) => `at ${new Date(date).toISOString().slice(0, 16)}` }));
vi.mock('@duncit/app-settings', async (importOriginal) => ({ ...(await importOriginal<typeof import('@duncit/app-settings')>()), useDateFormat: () => dates }));
const userCtx = vi.hoisted(() => ({ roles: ['MARKETING_MANAGER'] as string[] }));
vi.mock('@duncit/user-context', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/user-context')>()),
  useUserData: () => ({ user: { user_id: 'u1', roles: userCtx.roles } }),
}));
const dialogs = vi.hoisted(() => ({ notify: vi.fn() }));
vi.mock('@duncit/dialogs', async (importOriginal) => ({ ...(await importOriginal<typeof import('@duncit/dialogs')>()), notify: dialogs.notify }));
const polls = vi.hoisted(() => [] as boolean[]);
vi.mock('../../src/pages/competitors/usePolling', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../src/pages/competitors/usePolling')>();
  return {
    ...actual,
    usePolling: (running: boolean, start: (ms: number) => void, stop: () => void) => {
      polls.push(running);
      actual.usePolling(running, start, stop);
    },
  };
});

import CompetitorsAnalysisPage from '../../src/pages/competitors/analysis';

/** Marketing › Competitors › Competitors vs Duncit: the scores side by side, and the AI's comparison with its evidence. */

const open = (mocks: MockedResponse[], path = '/competitors/analysis') => renderWithProviders(<CompetitorsAnalysisPage />, { mocks, initialEntries: [path] });
const matrix = () => screen.findByRole('region', { name: 'Scores side by side' });

beforeEach(() => {
  vi.clearAllMocks();
  polls.length = 0;
  userCtx.roles = ['MARKETING_MANAGER'];
  seeTours();
});

describe('the scores side by side', () => {
  it('have a column to each dimension that counts, with its weight', async () => {
    open([businessesMock(), comparisonMock()]);
    const table = within(await matrix());
    expect(table.getByRole('button', { name: 'Sort by Reach (20)' })).toBeInTheDocument();
    expect(table.getByRole('button', { name: 'Sort by Website (15)' })).toBeInTheDocument();
    expect(table.queryByRole('button', { name: /Community/ })).not.toBeInTheDocument();
    const rows = (await table.findAllByTestId('table-row')).map((row) => within(row));
    expect(rows[0].getByRole('link', { name: 'Misfits' })).toHaveAttribute('href', '/competitors/all/c1');
    expect(rows[0].getByTestId('cell-by.REACH')).toHaveTextContent('90');
    expect(rows[0].getByTestId('cell-by.WEB')).toHaveTextContent('35');
    expect(rows[1].getByTestId('cell-name')).toHaveTextContent('Duncit (Pods)');
    expect(within(rows[1].getByTestId('cell-by.WEB')).getByText('Not measured')).toBeInTheDocument();
    // A subject with no dimension at all is not measured either, and is last.
    expect(rows[2].getByTestId('cell-name')).toHaveTextContent('Newcomer');
    expect(within(rows[2].getByTestId('cell-by.REACH')).getByText('Not measured')).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Scores side by side' })).toHaveAttribute('data-tinted', 'OWN:b1');
  });

  it('sort by a dimension', async () => {
    const subjects = [makeRanked(), makeRanked({ owner_id: 'c2', name: 'Playo', rank: 2, dimensions: scoresOf({ REACH: 12 }) }), OWN_RANKED];
    open([businessesMock(), comparisonMock(makeComparison({ subjects }))]);
    const table = within(await matrix());
    await table.findAllByTestId('table-row');
    fireEvent.click(table.getByRole('button', { name: 'Sort by Reach (20)' }));
    await waitFor(() => expect(table.getAllByTestId('cell-by.REACH').map((cell) => cell.textContent)).toEqual(['1212', '2020', '9090']));
  });
});

describe('waiting and failing', () => {
  it('shows a placeholder until the comparison is there', async () => {
    open([businessesMock(), comparisonMock(undefined, { waits: true })]);
    expect(await screen.findByTestId('analysis-loading')).toBeInTheDocument();
    expect(screen.queryByTestId('analysis-view')).not.toBeInTheDocument();
  });

  it('says why it could not be read', async () => {
    open([businessesMock(), comparisonMock(undefined, { failWith: 'Business not found' })]);
    expect(await screen.findByRole('alert')).toHaveTextContent('Business not found');
    expect(screen.queryByTestId('analysis-loading')).not.toBeInTheDocument();
  });

  it('asks for the business that is picked', async () => {
    const asked: Asked = [];
    open([businessesMock(), comparisonMock(undefined, { asked })], '/competitors/analysis?business=b2');
    await matrix();
    expect(asked).toEqual([{ business_id: 'b2' }]);
  });
});

describe('what the last try or the next comparison says', () => {
  const status = async () => within(await screen.findByRole('status'));

  it('is read out by itself: one is running, and the page asks again until it ends', async () => {
    const running = makeBusiness({ comparing: true, analysis_error: 'Old reason' });
    open([businessesMock([running]), comparisonMock(makeComparison({ business: running }))]);
    const line = await status();
    expect(line.getByText('A comparison is running. This page shows it when it is ready.')).toBeInTheDocument();
    expect(line.queryByText(/Old reason/)).not.toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveAttribute('aria-live', 'polite');
    expect(screen.getByTestId('compare-now')).toBeDisabled();
    expect(within(screen.getByTestId('compare-now')).getByText('Comparing…')).toBeInTheDocument();
    expect(polls.at(-1)).toBe(true);
  });

  it('the last one failed, and when the next one is', async () => {
    const failed = makeBusiness({ analysis_error: 'The AI is over its limit', next_analysis_at: '2026-12-05T06:00:00.000Z' });
    open([businessesMock([failed]), comparisonMock(makeComparison({ business: failed }))]);
    const line = await status();
    expect(line.getByText('The last comparison did not finish: The AI is over its limit')).toBeInTheDocument();
    expect(line.getByText('Next comparison at 2026-12-05T06:00')).toBeInTheDocument();
    expect(polls).not.toContain(true);
  });

  it('nothing, when nothing is wrong and none is planned', async () => {
    open([businessesMock(), comparisonMock()]);
    await matrix();
    expect(screen.getByRole('status')).toBeEmptyDOMElement();
  });
});

describe('Compare now', () => {
  it('compares the business that is shown, and then says it is running', async () => {
    const asked: Asked = [];
    const running = makeBusiness({ comparing: true });
    open([businessesMock(undefined, { times: 1 }), businessesMock([running]), comparisonMock(undefined, { times: 1 }), comparisonMock(makeComparison({ business: running })), compareMock({ asked })]);
    await matrix();
    fireEvent.click(screen.getByTestId('compare-now'));
    await waitFor(() => expect(dialogs.notify).toHaveBeenCalledWith('The comparison has started. It appears here when it is ready.', 'success'));
    expect(asked).toEqual([{ business_id: 'b1' }]);
    await waitFor(() => expect(within(screen.getByTestId('compare-now')).getByText('Comparing…')).toBeInTheDocument());
    expect(screen.getByText('A comparison is running. This page shows it when it is ready.')).toBeInTheDocument();
  });

  it('says why it could not start', async () => {
    open([businessesMock(), comparisonMock(), compareMock({ failWith: 'No competitor has been read' })]);
    await matrix();
    fireEvent.click(screen.getByTestId('compare-now'));
    await waitFor(() => expect(dialogs.notify).toHaveBeenCalledWith('No competitor has been read', 'error'));
  });

  it('is a manager’s', async () => {
    userCtx.roles = ['MARKETING_EDITOR'];
    open([businessesMock(), comparisonMock()]);
    await matrix();
    expect(screen.queryByTestId('compare-now')).not.toBeInTheDocument();
  });
});

describe('the comparison', () => {
  it('says what it found, our score then, and that an AI wrote it', async () => {
    open([businessesMock(), comparisonMock()]);
    const view = within(await screen.findByTestId('analysis-view'));
    expect(view.getByText('Misfits leads on reach')).toBeInTheDocument();
    expect(view.getByText('at 2026-11-29T06:00 · Your score then: 55.4 of 100 · 3 suggestions added')).toBeInTheDocument();
    expect(view.getByText('They post twice as often.')).toBeInTheDocument();
    for (const [title, item] of [['Strengths', 'Pet-friendly pods'], ['Weaknesses', 'Few reels'], ['Opportunities', 'Noida'], ['Threats', 'Cheaper games']]) {
      expect(view.getByText(title)).toBeInTheDocument();
      expect(view.getByText(item)).toBeInTheDocument();
    }
    expect(view.getByText('Written by AI from what was read. Check the evidence before acting on it.')).toBeInTheDocument();
  });

  it('gives each point with whom it is about, both sides, the gap, what to do and what it rests on', async () => {
    open([businessesMock(), comparisonMock()]);
    const view = within(await screen.findByTestId('analysis-view'));
    expect(view.getByText('Recap reels')).toBeInTheDocument();
    expect(view.getByText('Content')).toBeInTheDocument();
    expect(view.getByText('Impact: High')).toBeInTheDocument();
    const point = within(view.getByTestId('analysis-point'));
    expect(point.getByRole('link', { name: 'Misfits' })).toHaveAttribute('href', '/competitors/all/c1');
    for (const [title, text] of [
      ['What they do', 'Post a reel after every game'],
      ['What we do', 'Post a photo a week'],
      ['The gap', 'Four reels a week'],
      ['What to do', 'Post a recap reel after every pod'],
    ]) {
      expect(point.getByText(title)).toBeInTheDocument();
      expect(point.getByText(text)).toBeInTheDocument();
    }
    expect(point.getByRole('link', { name: 'Sunday recap' })).toHaveAttribute('href', 'https://www.instagram.com/p/abc/');
  });

  it('never links a point to our own row, and leaves out what a point does not say', async () => {
    const bare = makePoint({ competitor_ids: ['b1', 'gone'], competitors_do: '', evidence: [] });
    open([businessesMock(), comparisonMock(makeComparison({ history: [makeAnalysis({ points: [bare], headline: '', created_at: null, own_score: null, suggestion_count: 0 })] }))]);
    const view = within(await screen.findByTestId('analysis-view'));
    expect(view.getByText('Competitors vs Duncit')).toBeInTheDocument();
    expect(view.getByText('Your score then: Not measured · 0 suggestions added')).toBeInTheDocument();
    expect(view.queryByRole('link')).not.toBeInTheDocument();
    expect(view.queryByText('What they do')).not.toBeInTheDocument();
    expect(view.queryByText('Based on')).not.toBeInTheDocument();
  });

  it('may be an earlier one', async () => {
    const history = [makeAnalysis(), makeAnalysis({ id: 'a0', headline: 'Level on reach', created_at: '2026-11-20T06:00:00.000Z' }), makeAnalysis({ id: 'old', headline: 'The first one', created_at: null })];
    open([businessesMock(), comparisonMock(makeComparison({ history }))]);
    expect(await screen.findByText('Misfits leads on reach')).toBeInTheDocument();
    const picker = screen.getByRole('combobox', { name: 'Comparison of' });
    expect(picker).toHaveTextContent('at 2026-11-29T06:00');
    fireEvent.mouseDown(picker);
    expect(within(screen.getByRole('listbox')).getAllByRole('option').map((option) => option.textContent)).toEqual(['at 2026-11-29T06:00', 'at 2026-11-20T06:00', 'old']);
    fireEvent.click(within(screen.getByRole('listbox')).getByRole('option', { name: 'at 2026-11-20T06:00' }));
    expect(await screen.findByText('Level on reach')).toBeInTheDocument();
    expect(screen.queryByText('Misfits leads on reach')).not.toBeInTheDocument();
  });

  it('is not picked from when there is only one', async () => {
    open([businessesMock(), comparisonMock()]);
    await screen.findByTestId('analysis-view');
    expect(screen.queryByTestId('analysis-history')).not.toBeInTheDocument();
  });

  it('before the first one, says how to get one', async () => {
    open([businessesMock(), comparisonMock(makeComparison({ history: [], subjects: [] }))]);
    const empty = within(await screen.findByTestId('analysis-empty'));
    expect(empty.getByText('No comparison yet')).toBeInTheDocument();
    expect(empty.getByText('Add a competitor and let it be read. A manager can then press Compare now.')).toBeInTheDocument();
    expect(await screen.findByTestId('table-empty')).toHaveTextContent('Nothing has been read yet.');
  });
});
