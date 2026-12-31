import type { ComponentProps } from 'react';
import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import PodDetailAccordions from '../PodDetailAccordions';

const basePod = {
  pod_description: 'A great pod',
  pod_info: 'Some info',
  what_this_pod_offers: ['Snacks', 'Music'],
  available_perks: ['Free drink'],
  place_charges: [],
  payment_terms: '',
  pod_amount: 200,
  pod_attendees: ['a1'],
  pod_hosts_id: ['h1'],
  no_of_spots: 10,
  pod_date_time: new Date(Date.now() + 86400000).toISOString(),
};

const baseProps: ComponentProps<typeof PodDetailAccordions> = {
  pod: basePod,
  club: { club_name: 'Club X', club_slug: 'club-x' },
  hosts: [{ user_id: 'h1', full_name: 'Host One' }],
  isFree: false,
  priceCompute: (amt: number) => ({
    subtotal: amt,
    fee: 0,
    feePct: 0,
    gst: amt * 0.18,
    gstPct: 18,
    total: amt * 1.18,
    currency: '₹',
  }),
  categoryCrumbs: ['Music', 'Live'] as readonly string[],
};

const renderAccordions = (overrides: Partial<typeof baseProps> = {}) =>
  render(
    <MemoryRouter>
      <PodDetailAccordions {...baseProps} {...overrides} />
    </MemoryRouter>
  );

describe('PodDetailAccordions', () => {
  it('keeps what a member decides on open, in reading order, with the page cards before the club', () => {
    renderAccordions({ children: <div data-testid="page-cards" /> });
    const order = [
      ...screen
        .getByTestId('pod-detail-accordions')
        .querySelectorAll('[data-testid^="pod-section-"]:not([data-testid*="header"]), [data-testid="page-cards"]'),
    ].map((node) => node.getAttribute('data-testid'));
    expect(order).toEqual([
      'pod-section-about',
      'pod-section-offers',
      'pod-section-perks',
      'pod-section-hosts',
      'page-cards',
      'pod-section-club',
    ]);
    expect(screen.getByText('A great pod')).toBeVisible();
    expect(screen.getByText('Snacks')).toBeVisible();
    expect(screen.getByText('Free drink')).toBeVisible();
    expect(screen.getByText('Club X')).toBeVisible();
  });

  it('does not render optional terms/charges sections when absent', () => {
    renderAccordions();
    expect(screen.queryByText('Payment terms')).not.toBeInTheDocument();
    expect(screen.queryByText('Place charges')).not.toBeInTheDocument();
  });

  it('renders payment terms and place charges when present', () => {
    renderAccordions({
      pod: {
        ...basePod,
        payment_terms: '  Pay in full before start  ',
        place_charges: [{ label: 'Corkage', amount: 50 }] as any,
      },
    });
    expect(screen.getByText('Payment terms')).toBeInTheDocument();
    expect(screen.getByText('Pay in full before start')).toBeInTheDocument();
    expect(screen.getByText('Place charges')).toBeInTheDocument();
  });

  it('opens and closes a detail row on its own', () => {
    renderAccordions();
    const payment = screen.getByRole('button', { name: 'Payment details' });
    const admins = screen.getByRole('button', { name: 'Club Admin Details' });
    expect(payment).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(payment);
    expect(payment).toHaveAttribute('aria-expanded', 'true');
    expect(admins).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(payment);
    expect(payment).toHaveAttribute('aria-expanded', 'false');
  });

  it('handles missing optional pod fields with defaults', () => {
    renderAccordions({
      pod: {
        pod_description: 'desc',
        pod_info: 'info',
        pod_amount: 'not-a-number' as any,
        pod_date_time: null as any,
      } as any,
      isFree: true,
    });
    expect(screen.getByText('Payment details')).toBeInTheDocument();
    // No empty heading over nothing.
    expect(screen.queryByText('What this pod offers')).not.toBeInTheDocument();
    expect(screen.queryByText('Available perks')).not.toBeInTheDocument();
  });
});
