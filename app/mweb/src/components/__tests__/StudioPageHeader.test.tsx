import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';

import StudioPageHeader from '../StudioPageHeader';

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
});
