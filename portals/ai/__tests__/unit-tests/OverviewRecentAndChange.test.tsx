/**
 * Dashboard pieces the page-level spec leaves out: how a change is worded for
 * every direction, and a recent call's log drawer closing again.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import RecentCalls from '../../src/pages/overview-dashboard/RecentCalls';
import { changeHint, pointsHint } from '../../src/pages/overview-dashboard/change';
import { OPENAI_LOG_ONE } from '../../src/pages/openai-logs/queries';
import { renderWithProviders } from '../testkit';
import { queryOptions, resetApollo } from '../hooks-mock';

vi.mock('@apollo/client/react', async (original) => ({ ...(await original<object>()), ...(await import('../hooks-mock')).hooks }));

/** Echoes the key and its value, so each assertion names the wording chosen. */
const t = ((key: string, options?: { vars?: { value?: number } }) => (options?.vars ? `${key}:${options.vars.value}` : key)) as never;

beforeEach(() => resetApollo());

describe('change wording', () => {
  it('words a percentage change up, down, flat or with nothing to compare', () => {
    expect(changeHint(t, 12.5)).toBe('ai.overview.changeUp:12.5');
    expect(changeHint(t, -3)).toBe('ai.overview.changeDown:-3');
    expect(changeHint(t, 0)).toBe('ai.overview.changeFlat');
    expect(changeHint(t, null)).toBe('ai.overview.changeNone');
  });

  it('words a rate change in points the same four ways', () => {
    expect(pointsHint(t, 1.5)).toBe('ai.overview.pointsUp:1.5');
    expect(pointsHint(t, -1.5)).toBe('ai.overview.pointsDown:-1.5');
    expect(pointsHint(t, 0)).toBe('ai.overview.changeFlat');
    expect(pointsHint(t, null)).toBe('ai.overview.changeNone');
  });
});

describe('recent calls', () => {
  it('opens a call with no model or error in the log drawer, and closes it', async () => {
    renderWithProviders(
      <RecentCalls calls={[{ id: 'log-2', task_label: 'Pod moderation scan', model: '', status: 'SUCCESS', total_tokens: 900, cost_usd: 0.01, duration_ms: 800, error_message: '', created_at: '2026-11-22T09:00:00.000Z' }]} />
    );
    expect(screen.getByText('Pod moderation scan')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /^Open the log of Pod moderation scan at / }));
    expect(queryOptions.get(OPENAI_LOG_ONE)).toMatchObject({ variables: { id: 'log-2' }, skip: false });
    fireEvent.click(await screen.findByRole('button', { name: 'Close' }));
    await waitFor(() => expect(queryOptions.get(OPENAI_LOG_ONE)).toMatchObject({ variables: { id: null }, skip: true }));
  });
});
