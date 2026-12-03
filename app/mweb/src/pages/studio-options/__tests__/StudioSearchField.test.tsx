import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { fallbackT } from '../../../i18n/fallback';
import StudioSearchField from '../StudioSearchField';

describe('StudioSearchField', () => {
  it('is the Studio menu’s search by default, cleared by its own button', () => {
    const onChange = vi.fn();
    render(<StudioSearchField value="pods" onChange={onChange} />);
    const box = screen.getByTestId('studio-search');
    expect(box).toHaveAccessibleName(fallbackT('studioMenu.search.label'));
    expect(box).toHaveAttribute('placeholder', fallbackT('studioMenu.search.placeholder'));
    fireEvent.click(screen.getByTestId('studio-search-clear'));
    expect(onChange).toHaveBeenCalledWith('');
  });

  it('takes a page’s own words and test id', () => {
    const onChange = vi.fn();
    render(
      <StudioSearchField value="" onChange={onChange} copy={{ label: 'Search amenities', placeholder: 'Wi-Fi, parking…', clear: 'Clear', testId: 'own-search' }} />,
    );
    const box = screen.getByTestId('own-search');
    expect(box).toHaveAccessibleName('Search amenities');
    expect(box).toHaveAttribute('placeholder', 'Wi-Fi, parking…');
    expect(screen.queryByTestId('own-search-clear')).toBeNull();
    fireEvent.change(box, { target: { value: 'wifi' } });
    expect(onChange).toHaveBeenCalledWith('wifi');
  });

  it('takes the focus only when opened from the header search icon', () => {
    render(<StudioSearchField value="" onChange={vi.fn()} focusOnOpen />);
    expect(screen.getByTestId('studio-search')).toHaveFocus();
  });
});
