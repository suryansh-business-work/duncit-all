/**
 * Step 4 — Details: what is settled (the summary), the host's payout, what the
 * pod is about, then the Organizer Terms, in that order, all on one form.
 * The parts have their own tests; this one checks how the step puts them together.
 */
import '@testing-library/jest-dom/vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { useForm } from 'react-hook-form';
import { describe, expect, it, vi } from 'vitest';

import { blankCreatePodForm, type CreatePodClub, type CreatePodForm, type CreatePodHostCategory, type CreatePodVenue } from '../../create-pod.types';
import { CreatePodScreenContext } from '../../ScreenGate';
import DetailsStep from '../DetailsStep';

const seen: {
  form?: CreatePodForm;
  summaryVenues?: readonly CreatePodVenue[];
  payoutVenues?: readonly CreatePodVenue[];
  categories?: readonly CreatePodHostCategory[];
} = {};

vi.mock('../../PodSummaryCard', () => ({
  default: ({ form, venues, onEdit }: { form: CreatePodForm; venues: CreatePodVenue[]; onEdit: () => void }) => {
    expect(form).toBe(seen.form);
    seen.summaryVenues = venues;
    return (
      <button type="button" data-testid="part-summary" onClick={onEdit}>
        summary
      </button>
    );
  },
}));
vi.mock('../../ReviewRows', () => ({
  default: ({ form, clubs, venues, onEdit }: { form: CreatePodForm; clubs: unknown; venues: unknown; onEdit: (screen: string) => void }) => {
    expect(form).toBe(seen.form);
    expect(clubs).toBe(CLUBS);
    expect(venues).toBe(VENUES);
    return (
      <button type="button" data-testid="part-rows" onClick={() => onEdit('ticket')}>
        rows
      </button>
    );
  },
}));
vi.mock('../../ReviewPayout', () => ({
  default: ({ form, venues }: { form: CreatePodForm; venues: CreatePodVenue[] }) => {
    expect(form).toBe(seen.form);
    seen.payoutVenues = venues;
    return <div data-testid="part-payout" />;
  },
}));
vi.mock('../BasicsStep', () => ({
  default: ({ form, hostCategories }: { form: CreatePodForm; hostCategories: CreatePodHostCategory[] }) => {
    expect(form).toBe(seen.form);
    seen.categories = hostCategories;
    return <div data-testid="part-basics" />;
  },
}));
vi.mock('../../TermsAgreement', () => ({
  default: ({ form }: { form: CreatePodForm }) => {
    expect(form).toBe(seen.form);
    return <div data-testid="part-terms" />;
  },
}));

// The parts are stubbed, so the step only has to hand the same list on.
const VENUES: CreatePodVenue[] = [];
const CLUBS: CreatePodClub[] = [];
const CATEGORIES: CreatePodHostCategory[] = [
  {
    super_category_id: 'super-1',
    category_id: 'cat-1',
    sub_category_id: 'sub-1',
    super_category_name: 'Arts',
    category_name: 'Crafts',
    sub_category_name: 'Pottery',
  },
];

function Harness({ onEdit }: Readonly<{ onEdit: (screen: string) => void }>) {
  const form = useForm({ defaultValues: { ...blankCreatePodForm } });
  // The one form every part must be handed, on whichever screen it is drawn.
  seen.form = form;
  return <DetailsStep form={form} hostCategories={CATEGORIES} clubs={CLUBS} venues={VENUES} onEdit={onEdit} />;
}

const parts = () =>
  within(screen.getByTestId('create-pod-details-step'))
    .queryAllByTestId(/^part-/)
    .map((part) => part.dataset.testid);

describe('DetailsStep', () => {
  it('outside the stepper draws the review, the basics and the terms in that order, on the same form', () => {
    render(<Harness onEdit={vi.fn()} />);
    expect(parts()).toEqual(['part-summary', 'part-rows', 'part-payout', 'part-basics', 'part-terms']);
    expect(seen.summaryVenues).toBe(VENUES);
    expect(seen.payoutVenues).toBe(VENUES);
    expect(seen.categories).toBe(CATEGORIES);
  });

  it('draws the pod page and the review as two screens', () => {
    const page = render(
      <CreatePodScreenContext.Provider value="page">
        <Harness onEdit={vi.fn()} />
      </CreatePodScreenContext.Provider>,
    );
    expect(parts()).toEqual(['part-basics']);
    page.unmount();
    render(
      <CreatePodScreenContext.Provider value="review">
        <Harness onEdit={vi.fn()} />
      </CreatePodScreenContext.Provider>,
    );
    expect(parts()).toEqual(['part-summary', 'part-rows', 'part-payout', 'part-terms']);
  });

  it('goes back to Time from the summary’s Edit, and to a row’s own screen from the row', () => {
    const onEdit = vi.fn();
    render(<Harness onEdit={onEdit} />);
    expect(onEdit).not.toHaveBeenCalled();
    fireEvent.click(screen.getByTestId('part-summary'));
    expect(onEdit).toHaveBeenLastCalledWith('time');
    fireEvent.click(screen.getByTestId('part-rows'));
    expect(onEdit).toHaveBeenLastCalledWith('ticket');
  });
});
