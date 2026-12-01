/**
 * The composer's model, Deep think and effort: the default is already chosen,
 * Deep think moves between a plain and a reasoning model, the efforts are the
 * picked model's own, and a costly model says so.
 */
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, within } from '@testing-library/react';
import type { IntelModel } from '../../src/graphql/chat';
import ModelControls, { type ModelChoice } from '../../src/pages/chat/composer/ModelControls';
import { mergeModels } from '../../src/pages/settings/models/mergeModels';
import { modelView, renderWithProviders } from '../testkit';

const option = (id: string, details: IntelModel['details'] = modelView({ id })): IntelModel => ({ id, label: id.toUpperCase(), enabled: true, is_default: false, details });
const sol = option('sol', modelView({ id: 'sol', reasoning: true, efforts: ['low', 'high'], default_effort: 'medium' }));
const astra = option('astra', modelView({ id: 'astra', reasoning: true, efforts: ['high'], effort: 'high', high_cost: true, warnings: [{ code: 'HIGH_COST', date: null, successor: null, days: null }] }));
const MODELS = [option('plain'), option('other'), sol, astra];

const draw = (value: Partial<ModelChoice> = {}, over: { models?: IntelModel[]; deepThinkModel?: string; defaultModel?: string; disabled?: boolean } = {}) => {
  const onChange = vi.fn();
  renderWithProviders(<ModelControls value={{ model: 'plain', effort: '', ...value }} onChange={onChange} models={MODELS} deepThinkModel="sol" defaultModel="plain" {...over} />);
  return onChange;
};
const deep = () => screen.getByRole('button', { name: /intel.composer.deepThink$/ });

describe('ModelControls', () => {
  it('shows the default when the chosen model is no longer on offer', () => {
    draw({ model: 'gone' });
    expect(screen.getByRole('combobox', { name: 'intel.composer.model' })).toHaveTextContent('intel.composer.modelValue:PLAIN');
  });

  it('lists every model with its price and forgets the effort of the last one', () => {
    const onChange = draw({ model: 'sol', effort: 'high' });
    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'intel.composer.model' }));
    const list = within(screen.getByRole('listbox'));
    expect(list.getAllByText(/shell.aiModels.priceTokens/)).toHaveLength(4);
    fireEvent.click(list.getByRole('option', { name: /OTHER/ }));
    expect(onChange).toHaveBeenCalledWith({ model: 'other', effort: '' });
  });

  it('switches Deep think on to the reasoning model, and off to the default', () => {
    const on = draw();
    expect(deep()).toHaveAttribute('aria-pressed', 'false');
    fireEvent.click(deep());
    expect(on).toHaveBeenCalledWith({ model: 'sol', effort: '' });
  });

  it('is on for any reasoning model and goes back to the default', () => {
    const off = draw({ model: 'astra' });
    expect(deep()).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(deep());
    expect(off).toHaveBeenCalledWith({ model: 'plain', effort: '' });
  });

  it('goes back to another plain model when the default itself reasons, and stays on when none is', () => {
    const off = draw({ model: 'sol' }, { defaultModel: 'sol' });
    fireEvent.click(deep());
    expect(off).toHaveBeenCalledWith({ model: 'plain', effort: '' });
  });

  it('cannot be switched off when every model reasons', () => {
    draw({ model: 'sol' }, { models: [sol, astra], defaultModel: 'sol' });
    expect(deep()).toBeDisabled();
  });

  it('offers no Deep think when no reasoning model is on', () => {
    draw({}, { deepThinkModel: '' });
    expect(screen.queryByRole('button', { name: /deepThink/ })).not.toBeInTheDocument();
  });

  it('offers the efforts of the picked model only', () => {
    const onChange = draw({ model: 'sol' });
    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'intel.composer.effort' }));
    const list = within(screen.getByRole('listbox'));
    expect(list.getAllByRole('option').map((o) => o.textContent)).toEqual(['shell.aiModels.effort.automaticIs:shell.aiModels.effort.medium', 'shell.aiModels.effort.low', 'shell.aiModels.effort.high']);
    fireEvent.click(list.getByRole('option', { name: 'shell.aiModels.effort.high' }));
    expect(onChange).toHaveBeenCalledWith({ model: 'sol', effort: 'high' });
  });

  it('has no effort for a model that takes none, nor for one outside the catalogue', () => {
    draw({ model: 'plain' }, { models: [option('plain', null)] });
    expect(screen.queryByRole('combobox', { name: 'intel.composer.effort' })).not.toBeInTheDocument();
  });

  it('warns about a high cost model', () => {
    draw({ model: 'astra' });
    expect(screen.getByText('shell.aiModels.warn.highCost')).toBeInTheDocument();
  });

  it('draws nothing to pick before the models arrive', () => {
    draw({ model: '' }, { models: [], deepThinkModel: '' });
    expect(screen.getByRole('combobox', { name: 'intel.composer.model' })).toBeInTheDocument();
  });
});

describe('mergeModels', () => {
  const saved = [
    { id: 'a', label: 'A', enabled: false, is_default: false },
    { id: 'gone', label: 'Gone', enabled: true, is_default: true },
    { id: 'gemini-2.5-pro', label: 'Gemini', enabled: true, is_default: false },
  ];

  it('keeps what was saved, adds what is new, drops what is off and keeps Gemini', () => {
    expect(mergeModels(saved, [{ id: 'a' }, { id: 'b' }])).toEqual([saved[0], { id: 'b', label: 'b', enabled: true, is_default: false }, saved[2]]);
  });

  it('shows the saved list when there is none to merge', () => {
    expect(mergeModels(saved, [])).toEqual(saved);
  });
});
