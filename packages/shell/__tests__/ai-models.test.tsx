/**
 * The OpenAI model picker every console shares: only switched-on models are
 * offered, the default is already selected, the price is shown in the unit it
 * is billed in, and every warning is a full sentence.
 */
import type { ReactElement } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MockedProvider } from '@apollo/client/testing/react';
import { useForm } from 'react-hook-form';
import type { OpenAiModelWarningCode } from '@duncit/gql-types';
import {
  EffortSelect,
  ModelNotice,
  ModelSelect,
  OPENAI_MODEL_OPTIONS,
  RhfModelSelect,
  effortLabel,
  modelUsd,
  priceText,
  warningLabel,
  warningSeverity,
  warningText,
  type ModelSelectProps,
  type ModelView,
} from '../src/ai-models';
import { fallbackT as t } from '../src/i18n/fallback';

const view = (over: Partial<ModelView> = {}): ModelView => ({
  id: 'gpt-x',
  kinds: ['CHAT'],
  enabled: true,
  available: true,
  reasoning: false,
  efforts: [],
  effort: '',
  default_effort: '',
  input_per_1m: 2,
  output_per_1m: 10,
  per_minute: null,
  per_1m_chars: null,
  high_cost: false,
  times_default: null,
  shutdown_date: null,
  successor: null,
  warnings: [],
  ...over,
});
const warn = (code: OpenAiModelWarningCode, over: Partial<ModelView['warnings'][number]> = {}) => ({ __typename: 'OpenAiModelWarning' as const, code, date: null, successor: null, days: null, ...over });

const MINI = view({ id: 'gpt-mini', input_per_1m: 0.05, output_per_1m: 0.5 });
const ASTRA = view({ id: 'gpt-astra', output_per_1m: 40, high_cost: true, times_default: 80, warnings: [warn('HIGH_COST')] });

const options = (over: { default_model?: string; options?: ModelView[] } = {}) => ({
  request: { query: OPENAI_MODEL_OPTIONS, variables: { kind: 'CHAT' as const } },
  result: { data: { openAiModelOptions: { __typename: 'OpenAiModelOptions' as const, kind: 'CHAT' as const, default_model: 'gpt-mini', options: [MINI, ASTRA].map((m) => ({ __typename: 'OpenAiModel' as const, ...m })), ...over } } },
  maxUsageCount: 5,
});

const draw = (ui: ReactElement, mocks: unknown[] = [options()]) => render(<MockedProvider mocks={mocks as never}>{ui}</MockedProvider>);

const drawSelect = (over: Partial<ModelSelectProps> = {}, mocks?: unknown[]) => {
  const onChange = vi.fn();
  draw(<ModelSelect kind="CHAT" value="" onChange={onChange} label="Model" {...over} />, mocks);
  return onChange;
};
const field = () => screen.getByRole('combobox', { name: /Model/ });
const open = async () => {
  fireEvent.mouseDown(field());
  return within(await screen.findByRole('listbox'));
};

describe('prices', () => {
  it('names the unit a model is billed in', () => {
    expect(priceText(view(), t)).toBe('$2.00 in, $10.00 out per 1M tokens');
    expect(priceText(view({ input_per_1m: 0.02, output_per_1m: null }), t)).toBe('$0.0200 per 1M tokens');
    expect(priceText(view({ input_per_1m: null, output_per_1m: null, per_minute: 0.006 }), t)).toBe('$0.0060 per minute');
    expect(priceText(view({ input_per_1m: null, output_per_1m: null, per_1m_chars: 15 }), t)).toBe('$15.00 per 1M characters');
    expect(priceText(view({ input_per_1m: null, output_per_1m: null }), t)).toBe('Price not published');
  });

  it('keeps the decimals a small rate needs', () => {
    expect(modelUsd(0)).toBe('$0.00');
    expect(modelUsd(0.05)).toBe('$0.0500');
    expect(modelUsd(12.5)).toBe('$12.50');
  });
});

describe('warnings', () => {
  const closing = { date: '2027-01-14', days: 45, successor: 'gpt-6-luna' };

  it('say what is wrong and what to use instead', () => {
    expect(warningText(warn('SHUTDOWN_SOON', closing), view(), t)).toMatch(/closes this model on .*2027.* \(45 days left\)\. It suggests gpt-6-luna instead\./);
    expect(warningText(warn('SHUTDOWN_SOON', { date: '2027-01-14' }), view(), t)).toMatch(/\(0 days left\)\.$/);
    expect(warningText(warn('SHUT_DOWN', closing), view(), t)).toMatch(/closed this model on .* It suggests gpt-6-luna instead\./);
    expect(warningText(warn('NOT_AVAILABLE'), view(), t)).toBe('OpenAI no longer lists this model for your API key.');
    expect(warningText(warn('UNPRICED'), view(), t)).toContain('No source has a price');
    expect(warningText(warn('PREVIEW'), view(), t)).toContain('preview model');
    expect(warningText(warn('HIGH_EFFORT'), view({ effort: 'xhigh' }), t)).toContain('Effort is set to Extra high.');
  });

  it('compare a high cost with the default only when it is the dearer one', () => {
    expect(warningText(warn('HIGH_COST'), ASTRA, t)).toBe('High cost: $2.00 in, $40.00 out per 1M tokens, 80 times the default model.');
    expect(warningText(warn('HIGH_COST'), view({ times_default: 1 }), t)).toBe('High cost: $2.00 in, $10.00 out per 1M tokens.');
    expect(warningText(warn('HIGH_COST'), view(), t)).toBe('High cost: $2.00 in, $10.00 out per 1M tokens.');
  });

  it.each([
    ['SHUT_DOWN', 'error', 'Closed by OpenAI'],
    ['NOT_AVAILABLE', 'error', 'Not available'],
    ['HIGH_COST', 'warning', 'High cost'],
    ['SHUTDOWN_SOON', 'warning', 'Closing soon'],
    ['HIGH_EFFORT', 'warning', 'High effort'],
    ['UNPRICED', 'info', 'No price'],
    ['PREVIEW', 'info', 'Preview'],
  ] as const)('%s is an %s labelled "%s"', (code, severity, label) => {
    expect(warningSeverity(code)).toBe(severity);
    expect(warningLabel(code, t)).toBe(label);
  });

  it('are drawn under the price', () => {
    draw(<ModelNotice model={view({ warnings: [warn('PREVIEW'), warn('UNPRICED')] })} />);
    expect(screen.getByText('$2.00 in, $10.00 out per 1M tokens')).toBeInTheDocument();
    expect(screen.getAllByRole('alert')).toHaveLength(2);
  });
});

describe('EffortSelect', () => {
  it('names every effort, and one OpenAI adds later by its own name', () => {
    expect(['none', 'minimal', 'low', 'medium', 'high', 'xhigh', 'max', 'ultra'].map((e) => effortLabel(e, t))).toEqual(['None', 'Minimal', 'Low', 'Medium', 'High', 'Extra high', 'Maximum', 'ultra']);
  });

  it('draws nothing for a model that takes no effort', () => {
    const { container } = draw(<EffortSelect efforts={[]} value="" onChange={vi.fn()} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('starts on automatic, says what that is, and reports the pick', () => {
    const onChange = vi.fn();
    draw(<EffortSelect efforts={['low', 'high']} value="gone" automatic="medium" onChange={onChange} />);
    const select = screen.getByRole('combobox', { name: /Effort/ });
    expect(select).toHaveTextContent('Automatic (Medium)');
    fireEvent.mouseDown(select);
    fireEvent.click(within(screen.getByRole('listbox')).getByRole('option', { name: 'High' }));
    expect(onChange).toHaveBeenCalledWith('high');
  });

  it('is named by its model where several share a page', () => {
    draw(<EffortSelect efforts={['low']} value="low" ariaLabel="Effort of gpt-x" onChange={vi.fn()} />);
    const select = screen.getByRole('combobox', { name: 'Effort of gpt-x' });
    expect(select).toHaveTextContent('Low');
    fireEvent.mouseDown(select);
    expect(within(screen.getByRole('listbox')).getByRole('option', { name: 'Automatic' })).toBeInTheDocument();
  });
});

describe('ModelSelect', () => {
  it('starts on the default, with its price', async () => {
    drawSelect();
    await waitFor(() => expect(field()).toHaveValue('Default (gpt-mini)'));
    expect(screen.getByText('$0.0500 in, $0.50 out per 1M tokens')).toBeInTheDocument();
  });

  it('offers the switched-on models with their warnings, and hands over what is known about the pick', async () => {
    const onChange = drawSelect();
    await waitFor(() => expect(field()).toHaveValue('Default (gpt-mini)'));
    const list = await open();
    expect(list.getAllByRole('option')).toHaveLength(3);
    expect(list.getByText('High cost')).toBeInTheDocument();
    fireEvent.click(list.getByRole('option', { name: /gpt-astra/ }));
    expect(onChange).toHaveBeenCalledWith('gpt-astra', expect.objectContaining({ id: 'gpt-astra', high_cost: true }));
  });

  it('goes back to the default as an empty value', async () => {
    const onChange = drawSelect({ value: 'gpt-astra' });
    expect(await screen.findByText(/80 times the default model/)).toBeInTheDocument();
    fireEvent.click((await open()).getByRole('option', { name: /Default \(gpt-mini\)/ }));
    expect(onChange).toHaveBeenCalledWith('', undefined);
  });

  it('has no default entry where a model must be named', async () => {
    drawSelect({ value: 'gpt-mini', required: true });
    await screen.findByTestId('model-notice');
    expect((await open()).getAllByRole('option')).toHaveLength(2);
  });

  it('keeps a saved model that was switched off visible, and says the default is used', async () => {
    drawSelect({ value: 'gpt-old', error: 'Pick a model' });
    expect(await screen.findByText(/gpt-old is switched off in the Tech portal/)).toBeInTheDocument();
    expect(field()).toHaveValue('gpt-old');
    expect(screen.getByText('Pick a model')).toBeInTheDocument();
    // Listed without a price: nothing is known about it any more.
    expect((await open()).getByRole('option', { name: 'gpt-old' })).toBeInTheDocument();
  });

  it('never calls a Claude or Gemini model switched off', async () => {
    drawSelect({ value: 'claude-opus-5-5', hint: 'Runs the prompt' });
    expect(await screen.findByText('Runs the prompt')).toBeInTheDocument();
    await waitFor(() => expect(field()).toHaveValue('claude-opus-5-5'));
    expect(screen.queryByText(/is switched off/)).not.toBeInTheDocument();
  });

  it('starts on the default where a name can be typed too', async () => {
    drawSelect({ allowCustom: true });
    await waitFor(() => expect(field()).toHaveValue('Default (gpt-mini)'));
  });

  it('takes a typed name where the feature allows one, and clears back to the default', async () => {
    const onChange = drawSelect({ allowCustom: true, value: 'gpt-astra' });
    await screen.findByText(/80 times the default model/);
    fireEvent.change(field(), { target: { value: ' gemini-3-pro ' } });
    fireEvent.keyDown(field(), { key: 'Enter' });
    expect(onChange).toHaveBeenLastCalledWith('gemini-3-pro', undefined);
    fireEvent.change(field(), { target: { value: '' } });
    expect(onChange).toHaveBeenLastCalledWith('', undefined);
  });

  it('works while there is no default, and says when the list cannot be read', async () => {
    const { unmount } = draw(<ModelSelect kind="CHAT" value="" onChange={vi.fn()} label="Model" />, [options({ default_model: '', options: [] })]);
    await waitFor(() => expect(field()).toHaveValue('Default model'));
    unmount();
    draw(<ModelSelect kind="CHAT" value="" onChange={vi.fn()} label="Model" />, [{ request: { query: OPENAI_MODEL_OPTIONS, variables: { kind: 'CHAT' } }, error: new Error('offline') }]);
    expect(await screen.findByText(/The model list could not be loaded: .*offline/)).toBeInTheDocument();
  });
});

describe('RhfModelSelect', () => {
  function Form({ model }: Readonly<{ model: string | null }>) {
    const { control, watch, setError } = useForm<{ model: string | null }>({ defaultValues: { model } });
    return (
      <>
        <button type="button" onClick={() => setError('model', { message: 'Choose another model' })}>
          refuse
        </button>
        <RhfModelSelect control={control} name="model" kind="CHAT" label="Model" />
        <output>{watch('model') ?? 'none'}</output>
      </>
    );
  }

  it('reads and writes the form value', async () => {
    draw(<Form model="" />);
    await waitFor(() => expect(field()).toHaveValue('Default (gpt-mini)'));
    fireEvent.click((await open()).getByRole('option', { name: /gpt-astra/ }));
    expect(screen.getByRole('status')).toHaveTextContent('gpt-astra');
    fireEvent.click(screen.getByRole('button', { name: 'refuse' }));
    expect(await screen.findByText('Choose another model')).toBeInTheDocument();
  });

  it('reads a missing value as the default', async () => {
    draw(<Form model={null} />);
    await waitFor(() => expect(field()).toHaveValue('Default (gpt-mini)'));
  });
});
