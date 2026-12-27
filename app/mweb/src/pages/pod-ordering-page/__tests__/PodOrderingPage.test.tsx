import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { describe, expect, it } from 'vitest';
import CoinTerms from '../../../components/CoinTerms';
import PodOrderingLink from '../../../components/PodOrderingLink';
import PodOrderingPage from '..';

const mount = () =>
  render(
    <MemoryRouter initialEntries={['/list']}>
      <Routes>
        <Route path="/list" element={<PodOrderingLink />} />
        <Route path="/how-pods-are-ordered" element={<PodOrderingPage />} />
      </Routes>
    </MemoryRouter>,
  );

describe('How pods are ordered', () => {
  it('opens from a list, and the back button returns to it', () => {
    mount();
    fireEvent.click(screen.getByRole('link', { name: 'How pods are ordered' }));
    expect(screen.getByTestId('pod-ordering-page')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /back/i }));
    expect(screen.getByTestId('pod-ordering-link')).toBeInTheDocument();
  });

  it('numbers the reasons of each list, the strongest first', () => {
    mount();
    fireEvent.click(screen.getByTestId('pod-ordering-link'));
    const reasons = within(screen.getByTestId('pod-ordering-search')).getAllByRole('listitem');
    expect(reasons[0]).toHaveTextContent('Clubs with a pod in the next 7 days');
    expect(reasons[1]).toHaveTextContent('more followers');
    expect(screen.getByTestId('pod-ordering-ads')).toHaveTextContent('Sponsored');
  });
});

describe('CoinTerms', () => {
  it('explains the round-up at checkout, and who gives the coins on the coin page', () => {
    const { rerender } = render(<CoinTerms place="checkout" />);
    expect(screen.getByTestId('coin-terms')).toHaveTextContent('next whole rupee');
    expect(screen.getByTestId('coin-terms')).not.toHaveTextContent('Duncit gives you');
    rerender(<CoinTerms place="coinPage" />);
    expect(screen.getByTestId('coin-terms')).toHaveTextContent('Duncit gives you these coins');
  });
});
