import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { strategicFallbackT as t } from '@duncit/strategic-network';
import { toWeightsForm, toWeightsInput, WeightsForm, type WeightsFormValues } from '.';

const weights = { category: 25, proximity: 20, events: 20, pricing: 15, capacity: 10, contact: 10 };

const open = () => {
  const onSubmit = vi.fn<(values: WeightsFormValues) => Promise<void>>(async () => undefined);
  render(<WeightsForm initialValues={toWeightsForm(weights)} onSubmit={onSubmit} />);
  return onSubmit;
};
const type = (field: string, value: string) => fireEvent.change(screen.getByTestId(`weight-${field}`), { target: { value } });
const save = () => screen.getByTestId('weights-save');

describe('WeightsForm', () => {
  it('shows the weights in use and saves them once changed', async () => {
    const onSubmit = open();
    expect(screen.getByTestId('weight-category')).toHaveValue(25);
    type('category', '30');
    expect(save()).toBeDisabled();
    expect(screen.getByText(t('strategic.weights.mustTotal'))).toBeInTheDocument();
    expect(screen.getByTestId('weights-total')).toHaveTextContent(t('strategic.weights.total', { vars: { total: 105 } }));
    type('events', '15');
    expect(screen.queryByText(t('strategic.weights.mustTotal'))).toBeNull();
    fireEvent.click(save());
    await waitFor(() => expect(onSubmit).toHaveBeenCalledOnce());
    expect(toWeightsInput(onSubmit.mock.calls[0][0])).toEqual({ ...weights, category: 30, events: 15 });
  });

  it('adds up parts of a point without a stray decimal', () => {
    open();
    for (const [field, value] of Object.entries({ category: '33.3', proximity: '33.3', events: '33.4', pricing: '0', capacity: '0', contact: '0' })) type(field, value);
    expect(screen.getByTestId('weights-total')).toHaveTextContent(t('strategic.weights.total', { vars: { total: 100 } }));
    expect(save()).toBeEnabled();
  });

  it.each([
    ['a weight under 0', { category: '-10', proximity: '55' }],
    ['a weight over 100', { category: '101', proximity: '-56' }],
    ['an empty box', { category: '', proximity: '45' }],
  ])('refuses %s even when the total is 100', async (_name, change) => {
    const onSubmit = open();
    for (const [field, value] of Object.entries(change)) type(field, value);
    expect(save()).toBeEnabled();
    fireEvent.click(save());
    expect((await screen.findAllByText(t('strategic.weights.range'))).length).toBeGreaterThan(0);
    expect(onSubmit).not.toHaveBeenCalled();
  });
});
