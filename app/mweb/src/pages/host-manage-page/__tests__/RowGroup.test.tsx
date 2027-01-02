import '@testing-library/jest-dom/vitest';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { isAnimated } from '../../../components/motion/__tests__/isAnimated';
import RowGroup from '../RowGroup';

const group = (rise?: boolean) =>
  render(
    <RowGroup testId="group" rise={rise}>
      <div key="a">First</div>
      <div key="b">Second</div>
    </RowGroup>
  );

describe('RowGroup', () => {
  it('draws one card with a hairline between its rows, which rise on entry', () => {
    group();

    expect(screen.getByTestId('group').querySelectorAll('hr')).toHaveLength(1);
    expect(isAnimated(screen.getByText('First'))).toBe(true);
    expect(isAnimated(screen.getByText('Second'))).toBe(true);
  });

  it('leaves its rows still where the list around the cards does the rising', () => {
    group(false);

    expect(isAnimated(screen.getByText('First'))).toBe(false);
    expect(isAnimated(screen.getByText('Second'))).toBe(false);
  });
});
