import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';

import DeskPager from '../DeskPager';
import { fallbackT } from '../../../i18n/fallback';

const pageOf = (page: number, pages: number) => fallbackT('mweb.brandOrders.pageOf', { vars: { page, pages } });

const renderPager = (page: number, pages: number) => {
  const onPage = vi.fn();
  render(<DeskPager page={page} pages={pages} onPage={onPage} testId="pager" />);
  return onPage;
};

describe('DeskPager', () => {
  it('has nothing to show for a single page', () => {
    renderPager(1, 1);
    expect(screen.queryByTestId('pager')).not.toBeInTheDocument();
  });

  it('steps back and forward one page', () => {
    const onPage = renderPager(2, 5);
    fireEvent.click(screen.getByTestId('pager-prev'));
    fireEvent.click(screen.getByTestId('pager-next'));
    expect(onPage.mock.calls).toEqual([[1], [3]]);
  });

  it('stops at both ends and never reads past the last page', () => {
    renderPager(9, 3);
    expect(screen.getByTestId('pager-page-of')).toHaveTextContent(pageOf(3, 3));
    expect(screen.getByTestId('pager-next')).toBeDisabled();
    expect(screen.getByTestId('pager-prev')).toBeEnabled();
  });

  it('jumps straight to any page from the sheet, with the current one marked', () => {
    const onPage = renderPager(1, 5);
    expect(screen.getByTestId('pager-prev')).toBeDisabled();
    fireEvent.click(screen.getByTestId('pager-page-of'));
    expect(screen.getByTestId('pager-page-1')).toHaveAttribute('aria-current', 'page');
    expect(screen.getByTestId('pager-page-4')).not.toHaveAttribute('aria-current');
    fireEvent.click(screen.getByTestId('pager-page-4'));
    expect(onPage).toHaveBeenCalledWith(4);
  });

  it('closes the sheet without moving', () => {
    const onPage = renderPager(2, 3);
    fireEvent.click(screen.getByTestId('pager-page-of'));
    fireEvent.click(screen.getByTestId('pager-sheet-close'));
    expect(onPage).not.toHaveBeenCalled();
  });
});
