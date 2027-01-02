import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';

import PodFeedbackCard from '../PodFeedbackCard';

const card = (over: Partial<Parameters<typeof PodFeedbackCard>[0]> = {}) => {
  const props = {
    podTitle: 'Sunset Jam',
    rated: false,
    aspects: [],
    scores: {},
    onScore: vi.fn(),
    message: '',
    onMessage: vi.fn(),
    saving: false,
    failed: false,
    saved: false,
    onSubmit: vi.fn(),
    onLeave: vi.fn(),
    ...over,
  };
  render(<PodFeedbackCard {...props} />);
  return props;
};

describe('PodFeedbackCard', () => {
  it('pins Close and Submit to the foot of the page, outside the card', () => {
    const props = card({ scores: { OVERALL: 4 } });
    const bar = screen.getByTestId('pod-feedback-bar');
    const submit = screen.getByTestId('pod-feedback-submit');
    expect(bar).toContainElement(submit);
    expect(bar).toContainElement(screen.getByTestId('pod-feedback-skip'));
    expect(screen.getByTestId('pod-feedback-card')).not.toContainElement(submit);
    fireEvent.click(submit);
    fireEvent.click(screen.getByTestId('pod-feedback-skip'));
    expect(props.onSubmit).toHaveBeenCalledTimes(1);
    expect(props.onLeave).toHaveBeenCalledTimes(1);
  });

  it('says how the last send went, beside the buttons', () => {
    card({ failed: true, saved: true });
    const bar = screen.getByTestId('pod-feedback-bar');
    expect(bar).toContainElement(screen.getByTestId('pod-feedback-error'));
    expect(bar).toContainElement(screen.getByTestId('pod-feedback-saved'));
    expect(screen.getByTestId('pod-feedback-submit')).toBeDisabled();
  });
});
