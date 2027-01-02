import '@testing-library/jest-dom/vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { describe, expect, it } from 'vitest';
import DetailNotice from '../DetailNotice';

describe('DetailNotice', () => {
  it('says what is wrong and takes a deep-linked visitor back home', () => {
    render(
      <MemoryRouter initialEntries={['/club/gone']}>
        <Routes>
          <Route
            path="/club/:slug"
            element={
              <DetailNotice
                severity="warning"
                message="Club not found."
                testId="club-gone"
              />
            }
          />
          <Route path="/" element={<div>home route</div>} />
        </Routes>
      </MemoryRouter>,
    );
    expect(screen.getByTestId('club-gone')).toHaveTextContent(
      'Club not found.',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Go back' }));
    expect(screen.getByText('home route')).toBeInTheDocument();
  });
});
