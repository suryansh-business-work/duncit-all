/** One dish picked at the counter: its size, each choice group by its rules, the note, and the price of one. */
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { PosDish } from '../../pos.types';
import DishPickForm from './dish-pick.form';
import { dishPickDefaults, needsPick, pickPrice, toLineInput, togglePick } from './dish-pick.types';

const coffee: PosDish = {
  id: 'd-coffee',
  name: 'Cold coffee',
  category: 'Cold drinks',
  image_url: null,
  barcode: null,
  price_paise: 12000,
  station: 'BAR',
  available: true,
  sold_out: false,
  sizes: [
    { name: 'Regular', price_paise: 12000 },
    { name: 'Large', price_paise: 15000 },
  ],
  modifier_groups: [
    { name: 'Milk', required: true, choose: 'ONE', options: [{ name: 'Dairy', price_paise: 0 }, { name: 'Oat', price_paise: 3000 }] },
    { name: 'Extras', required: false, choose: 'MANY', options: [{ name: 'Ice cream', price_paise: 4000 }, { name: 'Syrup', price_paise: 2000 }] },
  ],
};

const plain: PosDish = { ...coffee, id: 'd-tea', name: 'Tea', price_paise: 2000, sizes: [], modifier_groups: [] };

const mount = (dish: PosDish = coffee) => {
  const onSubmit = vi.fn(async () => undefined);
  const onCancel = vi.fn();
  render(<DishPickForm dish={dish} symbol="₹" onSubmit={onSubmit} onCancel={onCancel} />);
  return { onSubmit, onCancel };
};

describe('DishPickForm', () => {
  it('opens on the first size, needs the required group, and prices what is picked', async () => {
    const { onSubmit } = mount();
    expect(screen.getByTestId('dish-pick-submit').textContent).toBe('Add · ₹120');
    fireEvent.click(screen.getByTestId('dish-pick-submit'));
    expect(await screen.findByText('Choose Milk')).toBeTruthy();
    fireEvent.click(screen.getByLabelText('Large · ₹150'));
    fireEvent.click(screen.getByLabelText('Oat · ₹30'));
    fireEvent.click(screen.getByLabelText('Ice cream · ₹40'));
    fireEvent.click(screen.getByLabelText('Syrup · ₹20'));
    fireEvent.click(screen.getByLabelText('Syrup · ₹20'));
    expect(screen.getByTestId('dish-pick-submit').textContent).toBe('Add · ₹220');
    fireEvent.change(screen.getByLabelText('Note for the kitchen (optional)'), { target: { value: ' No ice ' } });
    fireEvent.click(screen.getByTestId('dish-pick-submit'));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit).toHaveBeenCalledWith({ size: 'Large', picks: [['Oat'], ['Ice cream']], note: 'No ice' }, expect.anything());
  });

  it('names a free option without a price and says how each group is chosen', () => {
    mount();
    expect(screen.getByLabelText('Dairy')).toBeTruthy();
    expect(screen.getByText('Milk · Required')).toBeTruthy();
    expect(screen.getByText('Extras · Choose any')).toBeTruthy();
  });

  it('refuses a note longer than the kitchen keeps, and Cancel leaves', async () => {
    const { onSubmit, onCancel } = mount(plain);
    expect(screen.queryByText('Size')).toBeNull();
    fireEvent.change(screen.getByLabelText('Note for the kitchen (optional)'), { target: { value: 'x'.repeat(121) } });
    fireEvent.click(screen.getByTestId('dish-pick-submit'));
    expect(await screen.findByText('Keep it under 120 characters')).toBeTruthy();
    expect(onSubmit).not.toHaveBeenCalled();
    fireEvent.click(screen.getByTestId('dish-pick-cancel'));
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it('turns the pick into the line the server takes', () => {
    expect(toLineInput(coffee, { size: 'Large', picks: [['Oat'], []], note: ' ' })).toEqual({
      dish_id: 'd-coffee',
      size: 'Large',
      modifiers: [{ group: 'Milk', option: 'Oat' }],
      note: null,
      qty: 1,
    });
    expect(toLineInput(plain, dishPickDefaults(plain))).toEqual({ dish_id: 'd-tea', size: null, modifiers: [], note: null, qty: 1 });
    expect(pickPrice(coffee, { size: 'Gone', picks: [] })).toBe(12000);
    expect(togglePick('ONE', ['Dairy'], 'Oat')).toEqual(['Oat']);
    expect(needsPick(plain)).toBe(false);
    expect(needsPick({ ...plain, sizes: coffee.sizes })).toBe(true);
    expect(needsPick({ ...plain, modifier_groups: coffee.modifier_groups })).toBe(true);
  });

  it('takes a choice group the menu gained while the dish was open, and asks for it when it is required', async () => {
    const onSubmit = vi.fn(async () => undefined);
    const sugar = { name: 'Sugar', required: true, choose: 'ONE' as const, options: [{ name: 'Less', price_paise: 0 }, { name: 'None', price_paise: 0 }] };
    const view = render(<DishPickForm dish={plain} symbol="₹" onSubmit={onSubmit} onCancel={vi.fn()} />);
    view.rerender(<DishPickForm dish={{ ...plain, modifier_groups: [sugar] }} symbol="₹" onSubmit={onSubmit} onCancel={vi.fn()} />);
    fireEvent.click(screen.getByTestId('dish-pick-submit'));
    expect(await screen.findByText('Choose Sugar')).toBeTruthy();
    fireEvent.click(screen.getByLabelText('Less'));
    fireEvent.click(screen.getByTestId('dish-pick-submit'));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit).toHaveBeenCalledWith({ size: '', picks: [['Less']], note: '' }, expect.anything());
    expect(toLineInput({ ...plain, modifier_groups: [sugar] }, { size: '', picks: [], note: '' }).modifiers).toEqual([]);
  });
});
