/**
 * The gate's SurveyStepper is @duncit/earn's (behaviour covered in that
 * package) with mWeb's translator and page scroll plugged in — asserted here.
 */
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import SurveyStepper from '../SurveyStepper';
import type { ActiveSurvey } from '../queries';

const h = vi.hoisted(() => ({ scrollPageTo: vi.fn() }));
vi.mock('../../../app/pageScroll', () => ({ scrollPageTo: h.scrollPageTo }));

const SURVEY: ActiveSurvey = {
  id: 's1',
  kind: 'HOST',
  title: 'Host survey',
  questions: [
    { qid: 'sec1', type: 'SECTION', label: 'About you', help: null, required: false, multi: false, options: [] },
    { qid: 'a', type: 'TEXT', label: 'Name', help: null, required: false, multi: false, options: [] },
    { qid: 'sec2', type: 'SECTION', label: 'Your space', help: null, required: false, multi: false, options: [] },
    { qid: 'b', type: 'TEXT', label: 'City', help: null, required: false, multi: false, options: [] },
  ],
};

describe('survey-gate SurveyStepper', () => {
  it('reads mWeb’s copy: Continue is the default submit label', () => {
    const onSubmit = vi.fn();
    render(<SurveyStepper survey={{ ...SURVEY, questions: [] }} submitting={false} onSubmit={onSubmit} />);
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    expect(onSubmit).toHaveBeenCalledWith([]);
  });

  it('opens each section at the top of the page', () => {
    render(<SurveyStepper survey={SURVEY} submitting={false} onSubmit={vi.fn()} />);
    expect(screen.getByRole('button', { name: 'Back' })).toBeDisabled();
    expect(h.scrollPageTo).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    expect(screen.getByText('Your space')).toBeInTheDocument();
    expect(h.scrollPageTo).toHaveBeenCalledWith(0);
  });
});
