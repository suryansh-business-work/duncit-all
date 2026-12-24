/** A crash inside Ask AI stays inside it: the rest of the page is untouched and the person can retry or report. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { quietLogs } from './helpers/learningHooks';

const h = vi.hoisted(() => ({ crash: true }));
vi.mock('../src/learning-ask/useLearningAsk', () => ({
  useLearningAsk: () => {
    if (h.crash) throw new Error('chat exploded');
    return { lines: [], load: 'ready', pending: null, failed: null, canClear: false, ask: vi.fn(), clear: vi.fn(), reload: vi.fn() };
  },
}));

const { default: LearningAskAi } = await import('../src/learning-ask/LearningAskAi');

afterEach(() => {
  h.crash = true;
  vi.restoreAllMocks();
});

describe('LearningAskAi when it crashes', () => {
  it('shows Retry and Report an issue in its place and leaves the page around it alone', () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const logs = quietLogs();
    render(
      <>
        <p>The rest of the page</p>
        <LearningAskAi portal="crm" onOpenSource={vi.fn()} />
      </>,
    );
    expect(screen.getByTestId('error-boundary-fallback')).toBeInTheDocument();
    expect(screen.getByTestId('error-boundary-retry')).toBeInTheDocument();
    expect(screen.getByTestId('error-boundary-report')).toBeInTheDocument();
    expect(screen.getByText('The rest of the page')).toBeInTheDocument();
    expect(logs.error).toHaveBeenCalled();
    expect(screen.queryByTestId('learning-ask')).not.toBeInTheDocument();
  });

  it('brings the chat back on Retry once the cause is gone', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    quietLogs();
    render(<LearningAskAi portal="crm" onOpenSource={vi.fn()} />);
    h.crash = false;
    await userEvent.setup().click(screen.getByTestId('error-boundary-retry'));
    expect(await screen.findByTestId('learning-ask')).toBeInTheDocument();
    expect(screen.queryByTestId('error-boundary-fallback')).not.toBeInTheDocument();
  });
});
