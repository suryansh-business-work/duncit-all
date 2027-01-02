import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import OnboardingQuestionForm from './onboarding-question.form';
import { emptyQuestionForm, splitTags, toQuestionForm, toQuestionInput, type OnboardingQuestionFormValues } from './onboarding-question.types';

const renderForm = (initialValues: OnboardingQuestionFormValues = emptyQuestionForm(), error: string | null = null) => {
  const onSubmit = vi.fn().mockResolvedValue(undefined);
  render(
    <OnboardingQuestionForm open title="New onboarding question" initialValues={initialValues} saving={false} error={error} onClose={vi.fn()} onSubmit={onSubmit} />
  );
  return onSubmit;
};

const type = (testId: string, value: string) => fireEvent.change(screen.getByTestId(testId), { target: { value } });

describe('onboarding question form values', () => {
  it('splits tags on commas, trimming, dropping blanks and duplicates', () => {
    expect(splitTags(' commission, payout ,, commission ,')).toEqual(['commission', 'payout']);
    expect(splitTags('')).toEqual([]);
  });

  it('turns a row into form values and back into the mutation input', () => {
    const row = { id: 'q1', kind: 'VENUE', question: 'Q?', answer: 'A.', tags: ['a', 'b'], is_active: false, sort_order: 4 };
    const values = toQuestionForm(row);

    expect(values).toEqual({ kind: 'VENUE', question: 'Q?', answer: 'A.', tags: 'a, b', sort_order: 4, is_active: false });
    expect(toQuestionInput({ ...values, question: '  Q?  ' })).toEqual({
      kind: 'VENUE',
      question: 'Q?',
      answer: 'A.',
      tags: ['a', 'b'],
      sort_order: 4,
      is_active: false,
    });
  });

  it('reads an unknown kind from an older row as Everyone rather than breaking the select', () => {
    const row = { id: 'q1', kind: 'PET', question: 'Q', answer: 'A', tags: [], is_active: true, sort_order: 0 };
    expect(toQuestionForm(row).kind).toBe('GENERAL');
  });
});

describe('OnboardingQuestionForm', () => {
  it('says which way the sort order runs', () => {
    renderForm();
    expect(screen.getByText('Lower numbers come first.')).toBeInTheDocument();
  });

  it('refuses a blank question and answer, and does not submit', async () => {
    const onSubmit = renderForm();

    fireEvent.click(screen.getByTestId('question-form-save'));

    expect(await screen.findByText('Question is required')).toBeInTheDocument();
    expect(screen.getByText('Answer is required')).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('refuses an overlong tag and a negative sort order', async () => {
    const onSubmit = renderForm();
    type('question-form-question', 'Who pays for the venue?');
    type('question-form-answer', 'The host, from the ticket price.');
    type('question-form-tags', `ok, ${'t'.repeat(41)}`);
    type('question-form-sort', '-2');

    fireEvent.click(screen.getByTestId('question-form-save'));

    expect(await screen.findByText('A tag must be at most 40 characters')).toBeInTheDocument();
    expect(screen.getByText('Sort order cannot be negative')).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('refuses more than ten tags', async () => {
    const onSubmit = renderForm();
    type('question-form-question', 'Q');
    type('question-form-answer', 'A');
    type('question-form-tags', Array.from({ length: 11 }, (_, i) => `t${i}`).join(','));

    fireEvent.click(screen.getByTestId('question-form-save'));

    expect(await screen.findByText('At most 10 tags')).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('submits the chosen audience, text, tags, order and visibility', async () => {
    const onSubmit = renderForm();
    fireEvent.mouseDown(within(screen.getByTestId('question-form-kind')).getByRole('combobox'));
    fireEvent.click(await screen.findByTestId('question-kind-option-CLUB_ADMIN'));
    type('question-form-question', 'Can a club admin run two clubs?');
    type('question-form-answer', 'Yes, once both are approved.');
    type('question-form-tags', 'clubs, limits');
    type('question-form-sort', '2');
    fireEvent.click(screen.getByTestId('question-form-active'));

    fireEvent.click(screen.getByTestId('question-form-save'));

    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0]).toEqual({
      kind: 'CLUB_ADMIN',
      question: 'Can a club admin run two clubs?',
      answer: 'Yes, once both are approved.',
      tags: 'clubs, limits',
      sort_order: 2,
      is_active: false,
    });
  });

  it('shows the server error it is given', () => {
    renderForm(emptyQuestionForm(), 'Validation failed');
    expect(screen.getByTestId('question-form-error')).toHaveTextContent('Validation failed');
  });
});
