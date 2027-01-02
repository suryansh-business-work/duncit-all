/** The calendar's heading: the shared PageHeader, so a phone stacks the view switch and nav under the title. */
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import CalendarHeader from './CalendarHeader';

const mount = () => {
  const on = { view: vi.fn(), step: vi.fn(), today: vi.fn() };
  render(<CalendarHeader view="month" label="January 2027" onView={on.view} onStep={on.step} onToday={on.today} />);
  return on;
};

describe('CalendarHeader', () => {
  it('lists every control after the title', () => {
    mount();
    const header = screen.getByTestId('page-header');
    const title = within(header).getByRole('heading', { level: 1 });

    expect(header.firstElementChild).toContainElement(title);
    for (const id of ['meeting-calendar-view', 'meeting-calendar-prev', 'meeting-calendar-today', 'meeting-calendar-next']) {
      expect(header.lastElementChild).toContainElement(screen.getByTestId(id));
    }
    expect(screen.getByTestId('meeting-calendar-range')).toHaveTextContent('January 2027');
  });

  it('switches the view, and ignores a press on the one already shown', () => {
    const on = mount();

    fireEvent.click(screen.getByTestId('meeting-calendar-view-week'));
    fireEvent.click(screen.getByTestId('meeting-calendar-view-month'));

    expect(on.view.mock.calls).toEqual([['week']]);
  });

  it('steps back, forward and to today', () => {
    const on = mount();

    fireEvent.click(screen.getByTestId('meeting-calendar-prev'));
    fireEvent.click(screen.getByTestId('meeting-calendar-next'));
    fireEvent.click(screen.getByTestId('meeting-calendar-today'));

    expect(on.step.mock.calls).toEqual([[-1], [1]]);
    expect(on.today).toHaveBeenCalledTimes(1);
  });
});
