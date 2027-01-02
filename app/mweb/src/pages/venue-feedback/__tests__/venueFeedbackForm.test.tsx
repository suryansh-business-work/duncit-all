import '@testing-library/jest-dom/vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { VENUE_FEEDBACK_LIMITS, VENUE_FEEDBACK_TAGS } from '@duncit/utils';
import { fallbackT } from '../../../i18n/fallback';
import { VenueFeedbackForm, venueFeedbackDefaults, type VenueFeedbackFormProps } from '../venue-feedback-form';

/*
  Under test: the feedback form on its own — the overall stars are required,
  category stars are optional and only for the categories handed in, a cleared
  category is left out, the comment is held to the server's limit, quick notes
  stop at the limit, the consent starts unticked, and editing a visit already
  rated starts from what was said and says so. Messages are compared to the
  bundled English, so a hardcoded sentence here is the regression.
*/
const star = (count: number) => fallbackT('venueFeedback.form.star', { vars: { count: String(count) } });

const renderForm = (over: Partial<VenueFeedbackFormProps> = {}) => {
  const props: VenueFeedbackFormProps = {
    defaultValues: venueFeedbackDefaults('e1'),
    categories: ['SERVICE', 'CLEANLINESS'],
    editing: false,
    submitting: false,
    error: null,
    onDismissError: vi.fn(),
    onSubmit: vi.fn(),
    ...over,
  };
  render(<VenueFeedbackForm {...props} />);
  return props;
};

const overall = () => within(screen.getByTestId('venue-feedback-overall'));
const category = (key: string) => within(screen.getByTestId(`venue-feedback-category-${key}`));
const submittedValues = (props: VenueFeedbackFormProps) => vi.mocked(props.onSubmit).mock.calls[0][0];

beforeEach(() => {
  vi.clearAllMocks();
});

describe('VenueFeedbackForm', () => {
  it('draws every category star a full touch target tall', () => {
    renderForm();
    const icon = document.querySelector('[data-testid="venue-feedback-category-SERVICE"] .MuiRating-icon');
    expect(icon).toHaveStyle({ minHeight: '44px' });
  });

  it('pins Send, with a failure beside it, to the foot of the page', () => {
    renderForm({ error: 'Down' });
    const bar = screen.getByTestId('venue-feedback-send-bar');
    expect(bar).toContainElement(screen.getByTestId('venue-feedback-submit'));
    expect(bar).toContainElement(screen.getByTestId('venue-feedback-error'));
    expect(screen.getByTestId('venue-feedback-form')).toContainElement(bar);
  });

  it('needs the overall stars before it sends, and says so', async () => {
    const props = renderForm();
    fireEvent.click(screen.getByTestId('venue-feedback-submit'));
    expect(await screen.findByTestId('venue-feedback-overall-error')).toHaveTextContent(fallbackT('venueFeedback.form.overallRequired'));
    expect(props.onSubmit).not.toHaveBeenCalled();
  });

  it('sends stars, rated categories only, the trimmed comment, the notes and the consent', async () => {
    const props = renderForm();
    fireEvent.click(overall().getByLabelText(star(4)));
    fireEvent.click(category('SERVICE').getByLabelText(star(5)));
    fireEvent.change(screen.getByLabelText(fallbackT('venueFeedback.form.comment')), { target: { value: '  Lovely evening  ' } });
    fireEvent.click(screen.getByTestId('venue-feedback-tag-friendly'));
    fireEvent.click(screen.getByTestId('venue-feedback-tag-noisy'));
    fireEvent.click(screen.getByTestId('venue-feedback-tag-noisy'));
    fireEvent.click(screen.getByRole('checkbox', { name: fallbackT('venueFeedback.form.followUp') }));
    fireEvent.click(screen.getByTestId('venue-feedback-submit'));

    await waitFor(() => expect(props.onSubmit).toHaveBeenCalledTimes(1));
    expect(submittedValues(props)).toEqual({
      experienceId: 'e1',
      overall: 4,
      categories: { SERVICE: 5 },
      comment: 'Lovely evening',
      tags: ['friendly'],
      followUpConsent: true,
    });
  });

  it('leaves out a category the guest rated and then cleared', async () => {
    const props = renderForm();
    fireEvent.click(overall().getByLabelText(star(3)));
    const two = category('CLEANLINESS').getByLabelText(star(2));
    fireEvent.click(two, { clientX: 8, clientY: 8 });
    fireEvent.click(two, { clientX: 8, clientY: 8 });
    fireEvent.click(screen.getByTestId('venue-feedback-submit'));
    await waitFor(() => expect(props.onSubmit).toHaveBeenCalledTimes(1));
    expect(submittedValues(props).categories).toEqual({});
    expect(submittedValues(props).followUpConsent).toBe(false);
  });

  it('asks only about the categories the venue has, in their own words, and none when it has none', () => {
    renderForm({ categories: ['FOOD_BEVERAGE'] });
    expect(screen.getByTestId('venue-feedback-categories')).toHaveTextContent(fallbackT('venueFeedback.categories.FOOD_BEVERAGE'));
    expect(screen.queryByTestId('venue-feedback-category-SERVICE')).not.toBeInTheDocument();
  });

  it('shows no category section for a venue that asks about none', () => {
    renderForm({ categories: [] });
    expect(screen.queryByTestId('venue-feedback-categories')).not.toBeInTheDocument();
  });

  it('refuses a comment over the server limit', async () => {
    const props = renderForm();
    fireEvent.click(overall().getByLabelText(star(4)));
    fireEvent.change(screen.getByLabelText(fallbackT('venueFeedback.form.comment')), {
      target: { value: 'a'.repeat(VENUE_FEEDBACK_LIMITS.commentMax + 1) },
    });
    fireEvent.click(screen.getByTestId('venue-feedback-submit'));
    expect(
      await screen.findByText(fallbackT('venueFeedback.form.commentTooLong', { vars: { max: String(VENUE_FEEDBACK_LIMITS.commentMax) } })),
    ).toBeInTheDocument();
    expect(props.onSubmit).not.toHaveBeenCalled();
  });

  it('labels every quick note from the bundle and marks the picked ones as pressed', () => {
    renderForm({ defaultValues: { ...venueFeedbackDefaults('e1'), tags: ['clean'] } });
    expect(screen.getByRole('group', { name: fallbackT('venueFeedback.form.tags') })).toBeInTheDocument();
    for (const tag of VENUE_FEEDBACK_TAGS) {
      expect(screen.getByTestId(`venue-feedback-tag-${tag}`)).toHaveTextContent(fallbackT(`venueFeedback.tags.${tag}`));
    }
    expect(screen.getByTestId('venue-feedback-tag-clean')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByTestId('venue-feedback-tag-cosy')).toHaveAttribute('aria-pressed', 'false');
  });

  it('stops adding notes at the limit but still lets a picked one be taken off', async () => {
    // Feedback edited from an older build can hold a note this build does not list: it still counts.
    const picked = [...VENUE_FEEDBACK_TAGS.slice(0, VENUE_FEEDBACK_LIMITS.tagsMax - 1), 'legacy_note'];
    const [last] = VENUE_FEEDBACK_TAGS.slice(VENUE_FEEDBACK_LIMITS.tagsMax - 1);
    const props = renderForm({ defaultValues: { ...venueFeedbackDefaults('e1'), overall: 5, tags: picked } });
    expect(screen.getByTestId(`venue-feedback-tag-${last}`)).toHaveAttribute('aria-disabled', 'true');
    expect(screen.getByTestId(`venue-feedback-tag-${picked[0]}`)).not.toHaveAttribute('aria-disabled');

    fireEvent.click(screen.getByTestId(`venue-feedback-tag-${picked[0]}`));
    expect(screen.getByTestId(`venue-feedback-tag-${last}`)).not.toHaveAttribute('aria-disabled');
    fireEvent.click(screen.getByTestId('venue-feedback-submit'));
    await waitFor(() => expect(props.onSubmit).toHaveBeenCalledTimes(1));
    expect(submittedValues(props).tags).toEqual(picked.slice(1));
  });

  it('starts from the feedback already given on the visit and offers to update it', () => {
    renderForm({
      editing: true,
      defaultValues: venueFeedbackDefaults('e1', {
        overall: 2,
        categories: [{ category: 'SERVICE', rating: 1 }],
        comment: 'Slow tonight',
        tags: ['slow'],
        follow_up_consent: true,
      }),
    });
    expect(screen.getByTestId('venue-feedback-editing')).toHaveTextContent(fallbackT('venueFeedback.form.editing'));
    expect(overall().getByLabelText(star(2))).toBeChecked();
    expect(category('SERVICE').getByLabelText(star(1))).toBeChecked();
    expect(screen.getByLabelText(fallbackT('venueFeedback.form.comment'))).toHaveValue('Slow tonight');
    expect(screen.getByTestId('venue-feedback-tag-slow')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('checkbox', { name: fallbackT('venueFeedback.form.followUp') })).toBeChecked();
    expect(screen.getByTestId('venue-feedback-submit')).toHaveTextContent(fallbackT('venueFeedback.form.update'));
  });

  it('offers to send a fresh one, with the consent unticked', () => {
    renderForm();
    expect(screen.queryByTestId('venue-feedback-editing')).not.toBeInTheDocument();
    expect(screen.getByTestId('venue-feedback-submit')).toHaveTextContent(fallbackT('venueFeedback.form.submit'));
    expect(screen.getByRole('checkbox', { name: fallbackT('venueFeedback.form.followUp') })).not.toBeChecked();
  });

  it('shows the failure, which can be dismissed, and locks the form while sending', () => {
    const props = renderForm({ error: 'Feedback window closed', submitting: true });
    expect(screen.getByTestId('venue-feedback-error')).toHaveTextContent('Feedback window closed');
    fireEvent.click(screen.getByRole('button', { name: /close/i }));
    expect(props.onDismissError).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('venue-feedback-submit')).toBeDisabled();
    expect(screen.getByLabelText(fallbackT('venueFeedback.form.comment'))).toBeDisabled();
    expect(screen.getByTestId('venue-feedback-tag-friendly')).toHaveAttribute('aria-disabled', 'true');
  });
});
