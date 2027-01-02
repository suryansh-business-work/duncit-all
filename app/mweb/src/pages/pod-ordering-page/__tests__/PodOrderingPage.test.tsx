import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { describe, expect, it } from 'vitest';
import type { OrderingList } from '@duncit/utils';
import CoinTerms from '../../../components/CoinTerms';
import PodOrderingInfo from '../../../components/pod-ordering/PodOrderingInfo';
import PodOrderingPage from '..';

const mount = (list: OrderingList = 'pods') =>
  render(
    <MemoryRouter initialEntries={['/list']}>
      <Routes>
        <Route path="/list" element={<PodOrderingInfo list={list} />} />
        <Route path="/how-pods-are-ordered" element={<PodOrderingPage />} />
      </Routes>
    </MemoryRouter>,
  );

const openSheet = () => fireEvent.click(screen.getByTestId('pod-ordering-info'));
const openPage = () => {
  openSheet();
  fireEvent.click(screen.getByTestId('pod-ordering-see-all'));
};

describe('the ⓘ beside a list', () => {
  it('asks why these pods come first and answers in the order the code sorts by', () => {
    mount();
    expect(screen.queryByText('Your city and filters')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Why these pods first?' }));
    const reasons = within(screen.getByTestId('pod-ordering-sheet')).getAllByRole('listitem');
    expect(reasons.map((reason) => reason.textContent)).toEqual([
      'Your city and filtersOnly upcoming pods that match them',
      'Soonest firstThe pod that starts earliest is on top',
      'Ads never jump the lineThey are marked Sponsored, in their own places',
    ]);
  });

  it('asks about results or products where that is what the list holds', () => {
    mount('search');
    openSheet();
    expect(screen.getByTestId('pod-ordering-sheet')).toHaveTextContent('Why these results first?');
    expect(screen.getByTestId('pod-ordering-sheet')).toHaveTextContent('more followers');
  });

  it('closes on the cross and stays on the list', async () => {
    mount('shop');
    openSheet();
    fireEvent.click(screen.getByTestId('pod-ordering-sheet-close'));
    await waitFor(() => expect(screen.queryByTestId('pod-ordering-sheet-close')).not.toBeInTheDocument());
    expect(screen.getByTestId('pod-ordering-info')).toBeInTheDocument();
  });
});

describe('What you see first', () => {
  it('opens from the sheet, and the back button returns to the list', () => {
    mount();
    openPage();
    expect(screen.getByRole('heading', { level: 1, name: 'What you see first' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /back/i }));
    expect(screen.getByTestId('pod-ordering-info')).toBeInTheDocument();
  });

  it('starts with the Home pods open and opens one list at a time', () => {
    mount();
    openPage();
    const header = (key: string) => screen.getByTestId(`pod-ordering-${key}-header`);
    expect(header('pods')).toHaveAttribute('aria-expanded', 'true');
    fireEvent.click(header('search'));
    expect(header('search')).toHaveAttribute('aria-expanded', 'true');
    expect(header('pods')).toHaveAttribute('aria-expanded', 'false');
    const reasons = within(screen.getByTestId('pod-ordering-search-content')).getAllByRole('listitem');
    expect(reasons[0]).toHaveTextContent('Clubs with a pod in the next 7 days');
    fireEvent.click(header('search'));
    expect(header('search')).toHaveAttribute('aria-expanded', 'false');
  });

  it('keeps the promise about ads on screen', () => {
    mount();
    openPage();
    expect(screen.getByTestId('pod-ordering-ads')).toHaveTextContent('Ads are always marked');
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
