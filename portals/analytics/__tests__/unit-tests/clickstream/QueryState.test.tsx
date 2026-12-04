import { describe, expect, it, vi } from 'vitest';
import { CombinedGraphQLErrors } from '@apollo/client/errors';
import QueryState from '../../../src/pages/clickstream/common/QueryState';
import { byTestId, click, mount, queryTestId } from '../../dom';
import { copy } from '../../mocks/clickstream';

const failure = (message: string, code?: string) =>
  new CombinedGraphQLErrors({ errors: [{ message, extensions: code ? { code } : {} }] });

describe('a Clickstream read’s states', () => {
  it('shows the body once loaded', async () => {
    await mount(
      <QueryState loading={false} testId="qs">
        <span data-testid="body" />
      </QueryState>
    );
    expect(queryTestId('body')).not.toBeNull();
  });

  it('says nothing is there rather than drawing an empty body', async () => {
    await mount(
      <QueryState loading={false} empty testId="qs">
        <span data-testid="body" />
      </QueryState>
    );
    expect(byTestId('qs-empty').textContent).toBe(copy('analytics.clickstream.state.empty'));
    expect(queryTestId('body')).toBeNull();
  });

  it('reads a switched-off feature as information, not a failure', async () => {
    await mount(<QueryState loading={false} error={failure('Live Activity Stream is switched off in Clickstream configuration.', 'FEATURE_DISABLED')} testId="qs" />);
    expect(byTestId('qs-disabled').textContent).toContain(copy('analytics.clickstream.state.disabledTitle'));
    expect(byTestId('qs-disabled').textContent).toContain('Live Activity Stream is switched off');
    expect(queryTestId('qs-error')).toBeNull();
  });

  it('names a refused read as not allowed', async () => {
    await mount(<QueryState loading={false} error={failure('You may not view replays.', 'FORBIDDEN')} testId="qs" />);
    expect(byTestId('qs-forbidden').textContent).toContain(copy('analytics.clickstream.state.forbiddenTitle'));
  });

  it('offers a retry on any other failure, and the error wins over loading', async () => {
    const retry = vi.fn();
    await mount(<QueryState loading error={failure('Database timeout')} onRetry={retry} testId="qs" />);
    expect(byTestId('qs-error').textContent).toContain('Database timeout');
    const button = [...document.querySelectorAll('button')].find((b) => b.textContent === copy('analytics.clickstream.state.retry'));
    await click(button as HTMLElement);
    expect(retry).toHaveBeenCalledTimes(1);
  });
});
