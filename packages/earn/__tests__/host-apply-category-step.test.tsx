/**
 * The Super → Category → Sub picker that opens the host-apply flow and mWeb's
 * survey gate (moved here from mWeb's survey-gate suite with the component).
 * A level is required only when it has options, so a leaf never dead-ends.
 */
import type { ComponentProps } from 'react';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { CategoryStep, type CategoryScope } from '../src/host-apply/CategoryStep';
import {
  CATS_S1,
  SUBS_C1,
  SUPERS,
  catMock,
  fullCategoryMocks,
  openAndPick,
  renderWithApollo,
} from './host-apply-test-utils';

type StepProps = ComponentProps<typeof CategoryStep>;

const renderStep = (props: Partial<StepProps> = {}, mocks = fullCategoryMocks) => {
  const onContinue = props.onContinue ?? vi.fn();
  renderWithApollo(<CategoryStep submitting={false} onContinue={onContinue} {...props} />, mocks);
  return { onContinue: vi.mocked(onContinue) };
};

describe('CategoryStep', () => {
  it('renders three category fields and the Continue button', () => {
    renderStep();
    expect(screen.getByRole('combobox', { name: 'Super Category *' })).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'Category' })).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'Sub-Category' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Continue' })).toBeInTheDocument();
  });

  it('shows a warning when submitting with no super category selected', () => {
    const { onContinue } = renderStep();
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    expect(screen.getByTestId('category-error')).toHaveTextContent('Please select a Super Category.');
    expect(onContinue).not.toHaveBeenCalled();
  });

  it('walks super → category → sub, surfacing the required-at-each-level warnings then continues', async () => {
    const { onContinue } = renderStep();

    await openAndPick('Super Category *', 'Food');
    await screen.findByRole('combobox', { name: 'Category *' });

    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    expect(await screen.findByText('Please select a Category.')).toBeInTheDocument();

    await openAndPick('Category *', 'Snacks');
    // Picking clears the warning.
    expect(screen.queryByTestId('category-error')).toBeNull();
    await screen.findByRole('combobox', { name: 'Sub-Category *' });

    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    expect(await screen.findByText('Please select a Sub-Category.')).toBeInTheDocument();

    await openAndPick('Sub-Category *', 'Chips');
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));

    await waitFor(() => expect(onContinue).toHaveBeenCalledTimes(1));
    const [scope, labels] = onContinue.mock.calls[0];
    expect(scope).toEqual<CategoryScope>({ super_category_id: 's1', category_id: 'c1', sub_category_id: 'sub1' });
    expect(labels).toEqual({ super: 'Food', category: 'Snacks', sub: 'Chips' });
  });

  it('gives every option a test id made of its level and category id', async () => {
    renderStep();
    const input = screen.getByRole('combobox', { name: 'Super Category *' });
    fireEvent.mouseDown(input);
    fireEvent.click(input);
    expect(await screen.findByTestId('category-step-super-option-s1')).toHaveTextContent('Food');
    expect(screen.getByTestId('category-step-super-option-s2')).toHaveTextContent('Apparel');
  });

  it('clearing the super category resets the levels below it', async () => {
    renderStep();
    await openAndPick('Super Category *', 'Food');
    await openAndPick('Category *', 'Snacks');

    // MUI renders a filled field's clear (×) button but shows it only on hover/focus.
    fireEvent.click(within(screen.getByTestId('category-step-super')).getByLabelText('Clear'));

    await waitFor(() => expect(screen.getByRole('combobox', { name: 'Super Category *' })).toHaveValue(''));
    expect(screen.getByRole('combobox', { name: 'Category' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    expect(screen.getByText('Please select a Super Category.')).toBeInTheDocument();
  });

  it('continues immediately for a leaf super category with no children', async () => {
    const mocks = [...catMock('SUPER', null, SUPERS), ...catMock('CATEGORY', 's1', [])];
    const { onContinue } = renderStep({}, mocks);

    await openAndPick('Super Category *', 'Food');
    await waitFor(() => expect(screen.queryByRole('combobox', { name: 'Category *' })).toBeNull());

    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    await waitFor(() => expect(onContinue).toHaveBeenCalledTimes(1));
    const [scope, labels] = onContinue.mock.calls[0];
    expect(scope).toEqual({ super_category_id: 's1', category_id: '', sub_category_id: '' });
    expect(labels).toEqual({ super: 'Food', category: '', sub: '' });
  });

  it('seeds the picker from initialScope and disables ids in disabledIds', async () => {
    renderStep(
      {
        initialScope: { super_category_id: 's1', category_id: 'c1', sub_category_id: '' },
        disabledIds: ['sub1'],
      },
      [...catMock('SUPER', null, SUPERS), ...catMock('CATEGORY', 's1', CATS_S1), ...catMock('SUB', 'c1', SUBS_C1)],
    );

    await waitFor(() => expect(screen.getByRole('combobox', { name: 'Super Category *' })).toHaveValue('Food'));
    await waitFor(() => expect(screen.getByRole('combobox', { name: 'Category *' })).toHaveValue('Snacks'));

    const subInput = screen.getByRole('combobox', { name: 'Sub-Category *' });
    fireEvent.mouseDown(subInput);
    fireEvent.click(subInput);
    const chips = await screen.findByRole('option', { name: 'Chips' });
    expect(chips).toHaveAttribute('aria-disabled', 'true');
  });

  it('disables the Continue button and shows the loading label while submitting', () => {
    renderStep({ submitting: true });
    expect(screen.getByRole('button', { name: 'Loading…' })).toBeDisabled();
  });
});
