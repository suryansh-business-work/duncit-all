import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { PinnedAction } from '@duncit/ui/pinned-action';
import PinnedActionPage from '../PinnedActionPage';

describe('PinnedActionPage', () => {
  afterEach(cleanup);

  it("puts the page's main action on the pinned bar", () => {
    render(
      <PinnedActionPage>
        <PinnedAction testId="save-bar">
          <button type="button">Save</button>
        </PinnedAction>
      </PinnedActionPage>
    );
    expect(screen.getByTestId('save-bar').contains(screen.getByRole('button', { name: 'Save' }))).toBe(true);
  });
});
