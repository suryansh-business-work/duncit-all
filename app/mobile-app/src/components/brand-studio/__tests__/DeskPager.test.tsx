import { fireEvent, screen } from '@testing-library/react-native';

import { DeskPager } from '@/components/brand-studio/DeskPager';
import { renderWithProviders } from '@/utils/test-utils';

const renderPager = (page: number, pages: number) => {
  const onPage = jest.fn();
  renderWithProviders(<DeskPager page={page} pages={pages} onPage={onPage} testID="pager" />);
  return onPage;
};

describe('DeskPager', () => {
  it('has nothing to show for a single page', () => {
    renderPager(1, 1);
    expect(screen.queryByTestId('pager')).toBeNull();
  });

  it('steps back and forward one page', () => {
    const onPage = renderPager(2, 5);
    fireEvent.press(screen.getByTestId('pager-prev'));
    fireEvent.press(screen.getByTestId('pager-next'));
    expect(onPage.mock.calls).toEqual([[1], [3]]);
  });

  it('jumps straight to any page from the sheet, with the current one ticked', () => {
    const onPage = renderPager(1, 5);
    fireEvent.press(screen.getByTestId('pager-page-of'));
    expect(screen.getByTestId('pager-page-1')).toHaveProp('aria-checked', true);
    expect(screen.getByTestId('pager-page-4')).toHaveProp('aria-checked', false);
    fireEvent.press(screen.getByTestId('pager-page-4'));
    expect(onPage).toHaveBeenCalledWith(4);
    expect(screen.queryByTestId('pager-page-4')).toBeNull();
  });

  it('closes the sheet without moving', () => {
    const onPage = renderPager(2, 3);
    fireEvent.press(screen.getByTestId('pager-page-of'));
    fireEvent.press(screen.getByTestId('pager-sheet-close'));
    expect(screen.queryByTestId('pager-page-1')).toBeNull();
    expect(onPage).not.toHaveBeenCalled();
  });
});
