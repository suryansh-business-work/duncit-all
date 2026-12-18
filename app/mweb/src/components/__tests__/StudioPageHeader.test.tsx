import type { ReactElement } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';

import StudioPageHeader from '../StudioPageHeader';
import { StudioModeProvider } from '../../StudioModeContext';

const RENTED = 'Things guests can rent with a pod, like mats or projectors, and the bookings to mark back.';

describe('StudioPageHeader', () => {
  it('puts an ⓘ beside the title that names the page and explains it', async () => {
    render(
      <MemoryRouter>
        <StudioPageHeader title="Rented Items" info={RENTED} />
      </MemoryRouter>,
    );
    expect(screen.getByRole('heading', { level: 1, name: 'Rented Items' })).toBeInTheDocument();
    const info = screen.getByRole('button', { name: 'About Rented Items' });
    expect(screen.getByTestId('studio-page-header-info')).toContainElement(info);

    fireEvent.mouseOver(info);
    expect(await screen.findByRole('tooltip')).toHaveTextContent(RENTED);
  });

  it('draws no ⓘ for a page with nothing to explain', () => {
    render(
      <MemoryRouter>
        <StudioPageHeader title="Dashboard" />
      </MemoryRouter>,
    );
    expect(screen.queryByTestId('studio-page-header-info')).toBeNull();
    expect(screen.queryByRole('button', { name: /^About/ })).toBeNull();
    expect(screen.getByTestId('studio-page-header-back')).toBeInTheDocument();
  });

  it('draws the page glyph in the round mark only when the page has no back button', () => {
    const { rerender } = render(
      <MemoryRouter>
        <StudioPageHeader title="Venues" back={false} icon={<span data-testid="glyph" />} />
      </MemoryRouter>,
    );
    expect(screen.getByTestId('glyph')).toBeInTheDocument();
    expect(screen.queryByTestId('studio-page-header-back')).toBeNull();
    rerender(
      <MemoryRouter>
        <StudioPageHeader title="Venues" icon={<span data-testid="glyph" />} />
      </MemoryRouter>,
    );
    expect(screen.queryByTestId('glyph')).toBeNull();
    expect(screen.getByTestId('studio-page-header-back')).toBeInTheDocument();
  });

  it('draws neither a back button nor a mark outside a router', () => {
    render(<StudioPageHeader title="Venues" />);
    expect(screen.getByRole('heading', { level: 1, name: 'Venues' })).toBeInTheDocument();
    expect(screen.queryByTestId('studio-page-header-back')).toBeNull();
  });
});

const Where = () => <p data-testid="where">{useLocation().pathname}</p>;

/** The header on /here, opened after /before, with every other path printing where Back landed. */
const openHeader = (header: ReactElement) =>
  render(
    <StudioModeProvider>
      <MemoryRouter initialEntries={['/before', '/here']} initialIndex={1}>
        <Routes>
          <Route path="/here" element={header} />
          <Route path="*" element={<Where />} />
        </Routes>
      </MemoryRouter>
    </StudioModeProvider>,
  );

describe('StudioPageHeader back button', () => {
  afterEach(() => {
    globalThis.history.replaceState(null, '');
    localStorage.clear();
  });

  it('steps back when the page was reached by a step inside the app', () => {
    globalThis.history.replaceState({ idx: 1 }, '');
    openHeader(<StudioPageHeader title="Table" backTo="/venues/smart/tables" />);
    fireEvent.click(screen.getByTestId('studio-page-header-back'));
    expect(screen.getByTestId('where')).toHaveTextContent('/before');
  });

  it('goes to its backTo when the page was opened directly', () => {
    openHeader(<StudioPageHeader title="Table" backTo="/venues/smart/tables" />);
    fireEvent.click(screen.getByTestId('studio-page-header-back'));
    expect(screen.getByTestId('where')).toHaveTextContent('/venues/smart/tables');
  });

  it('without a backTo, goes to the open studio’s All options page', () => {
    localStorage.setItem('mweb_studio_mode', 'VENUE');
    openHeader(<StudioPageHeader title="Dashboard" />);
    fireEvent.click(screen.getByTestId('studio-page-header-back'));
    expect(screen.getByTestId('where')).toHaveTextContent('/venues/options');
  });

  it('without a backTo or a studio, goes to the menu', () => {
    openHeader(<StudioPageHeader title="Dashboard" />);
    fireEvent.click(screen.getByTestId('studio-page-header-back'));
    expect(screen.getByTestId('where')).toHaveTextContent('/menu');
  });
});
