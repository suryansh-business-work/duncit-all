import { ThemeProvider, createTheme } from '@mui/material/styles';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import SavedItemsToolbar from '../SavedItemsToolbar';
import { DEFAULT_SAVED_FILTERS } from '../savedItemsFilter';

const renderToolbar = () => {
  const onFilters = vi.fn();
  render(
    <ThemeProvider theme={createTheme()}>
      <SavedItemsToolbar
        search=""
        onSearch={vi.fn()}
        filters={DEFAULT_SAVED_FILTERS}
        onFilters={onFilters}
        categories={[]}
      />
    </ThemeProvider>
  );
  return { onFilters };
};

describe('SavedItemsToolbar', () => {
  it('opens the category filter from the Filter pill under the search', () => {
    renderToolbar();
    expect(screen.queryByTestId('saved-items-toolbar-filter-popover')).toBeNull();

    fireEvent.click(screen.getByTestId('saved-items-toolbar-filter'));

    expect(screen.getByTestId('saved-items-toolbar-filter-popover')).toBeTruthy();
  });

  it('opens the sort menu from the Sort pill and applies the choice', () => {
    const { onFilters } = renderToolbar();

    fireEvent.click(screen.getByTestId('saved-items-toolbar-sort'));
    fireEvent.click(screen.getByTestId('saved-items-toolbar-sort-PRICE_LOW'));

    expect(onFilters).toHaveBeenCalledWith({ ...DEFAULT_SAVED_FILTERS, sort: 'PRICE_LOW' });
  });
});
