import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import type { ReactNode } from 'react';
import { PinnedAction, PinnedActionProvider, useHasPinnedBar } from '../src/pinnedAction';

function Bar({ children, testId }: Readonly<{ children: ReactNode; testId: string }>) {
  return <div data-testid={testId}>{children}</div>;
}

const action = (
  <PinnedAction testId="save-bar">
    <button type="button">Save</button>
  </PinnedAction>
);

describe('PinnedAction', () => {
  afterEach(cleanup);

  it('leaves the action in place where no host pins', () => {
    const { container } = render(action);
    expect(screen.queryByTestId('save-bar')).toBeNull();
    expect(container.firstElementChild).toBe(screen.getByRole('button', { name: 'Save' }));
  });

  it('draws the action on the bar the host names', () => {
    render(<PinnedActionProvider bar={Bar}>{action}</PinnedActionProvider>);
    expect(screen.getByTestId('save-bar').contains(screen.getByRole('button', { name: 'Save' }))).toBe(true);
  });

  it('tells a shared form whether a host pins', () => {
    function Probe() {
      return <p>{String(useHasPinnedBar())}</p>;
    }
    render(<Probe />);
    expect(screen.getByText('false')).toBeTruthy();
    cleanup();
    render(
      <PinnedActionProvider bar={Bar}>
        <Probe />
      </PinnedActionProvider>,
    );
    expect(screen.getByText('true')).toBeTruthy();
  });
});
