/**
 * Step 4 — Details: what is settled (the summary), the host's payout, what the
 * pod is about, then the Organizer Terms, in that order, all on one form.
 * The parts have their own tests; this one checks how the step puts them together.
 */
import '@testing-library/jest-dom/vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { useForm } from 'react-hook-form';
import { describe, expect, it, vi } from 'vitest';

import { blankCreatePodForm, type CreatePodForm, type CreatePodHostCategory, type CreatePodVenue } from '../../create-pod.types';
import DetailsStep from '../DetailsStep';

const seen: {
  form?: CreatePodForm;
  summaryVenues?: readonly CreatePodVenue[];
  payoutVenues?: readonly CreatePodVenue[];
  categories?: readonly CreatePodHostCategory[];
} = {};

vi.mock('../../PodSummaryCard', () => ({
  default: ({ form, venues, onEdit }: { form: CreatePodForm; venues: CreatePodVenue[]; onEdit: () => void }) => {
    seen.form = form;
    seen.summaryVenues = venues;
    return (
      <button type="button" data-testid="part-summary" onClick={onEdit}>
        summary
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

function Harness({ onEditWhen }: Readonly<{ onEditWhen: () => void }>) {
  const form = useForm({ defaultValues: { ...blankCreatePodForm } });
  return <DetailsStep form={form} hostCategories={CATEGORIES} venues={VENUES} onEditWhen={onEditWhen} />;
}

describe('DetailsStep', () => {
  it('shows the summary, the payout, the basics and the terms in that order, on the same form', () => {
    render(<Harness onEditWhen={vi.fn()} />);
    const parts = within(screen.getByTestId('create-pod-details-step'))
      .getAllByTestId(/^part-/)
      .map((part) => part.dataset.testid);
    expect(parts).toEqual(['part-summary', 'part-payout', 'part-basics', 'part-terms']);
    expect(seen.summaryVenues).toBe(VENUES);
    expect(seen.payoutVenues).toBe(VENUES);
    expect(seen.categories).toBe(CATEGORIES);
  });

  it('goes back to Where & when from the summary’s Edit', () => {
    const onEditWhen = vi.fn();
    render(<Harness onEditWhen={onEditWhen} />);
    expect(onEditWhen).not.toHaveBeenCalled();
    fireEvent.click(screen.getByTestId('part-summary'));
    expect(onEditWhen).toHaveBeenCalledTimes(1);
  });
});
