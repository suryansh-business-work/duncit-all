/**
 * Environment › OpenAI › Models — the live list with its switches, efforts,
 * defaults, prices and warnings. What has to hold: a costly choice asks first,
 * a default is locked on, every save refreshes the page, and a source that
 * could not be read is said, never hidden.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { ModelSelectProps, ModelView } from '@duncit/shell';
import type { DuncitColumn } from '@duncit/table';
import { renderWithProviders } from '../testkit';
import { mutation, ops, resetOps } from '../mocks/ops';

const h = vi.hoisted(() => ({ refetchQueries: vi.fn(), picked: {} as Record<string, unknown>, error: vi.fn(), columns: [] as unknown[] }));
vi.mock('@apollo/client/react', async (io) => {
  const { apolloOpsFactory } = await import('../mocks/ops');
  return { ...(await apolloOpsFactory(io as never)), useApolloClient: () => ({ refetchQueries: h.refetchQueries, query: vi.fn() }) };
});
vi.mock('@duncit/dialogs', async (io) => (await import('../mocks/ops')).dialogsOpsFactory(io as never));
vi.mock('@duncit/logs', async (io) => {
  const actual = await io<typeof import('@duncit/logs')>();
  return { ...actual, logs: { ...actual.logs, portal: { ...actual.logs.portal, tech: { ...actual.logs.portal.tech, error: h.error } } } };
});
// The picker has its own suite in @duncit/shell; here it only has to report a pick.
vi.mock('@duncit/shell', async (io) => ({
  ...(await io<typeof import('@duncit/shell')>()),
  ModelSelect: (props: ModelSelectProps) => (
    <button type="button" aria-label={`pick ${props.label}`} disabled={props.disabled} onClick={() => props.onChange((h.picked[props.kind] as ModelView | undefined)?.id ?? 'unknown', h.picked[props.kind] as ModelView | undefined)}>
      {props.value || 'default'}
    </button>
  ),
}));
// The grid has its own suite too; every cell is drawn plainly, row by row.
vi.mock('@duncit/table', async (io) => ({
  ...(await io<typeof import('@duncit/table')>()),
  useApolloTableFetch: (_c: unknown, _q: unknown, _k: string, options: { extraFilters?: unknown }) => options.extraFilters,
  DuncitTable: ({ columns, refetchRef, fetchRows, getRowId }: { columns: DuncitColumn<ModelRow>[]; refetchRef: { current: (() => void) | null }; fetchRows: unknown; getRowId: (row: ModelRow) => string }) => {
    h.columns = columns;
    refetchRef.current = () => h.refetchQueries('table');
    return (
      <div data-testid="table" data-filters={JSON.stringify(fetchRows)}>
        {(ops.tableRows as ModelRow[]).map((row) => (
          <div key={getRowId(row)} data-testid={`row-${getRowId(row)}`}>
            {columns.map((column) => (
              <div key={column.field} data-col={column.field}>
                {column.cellRenderer ? column.cellRenderer(row) : String(column.valueGetter?.(row) ?? '')}
              </div>
            ))}
          </div>
        ))}
      </div>
    );
  },
}));
vi.mock('../../src/pages/environment/EnvVariablesTab', () => ({ default: ({ category }: { category: string }) => <div>keys of {category}</div> }));

import OpenAiSection from '../../src/pages/environment/OpenAiSection';
import OpenAiModelsPanel from '../../src/pages/environment/openai-models';
import { makeCostLimitsSchema } from '../../src/pages/environment/openai-models/cost-limits/cost-limits.types';
import { DEFAULT_KINDS, TABLE_KINDS, kindHint, kindLabel } from '../../src/pages/environment/openai-models/kinds';
import type { ModelRow } from '../../src/pages/environment/openai-models/queries';

const HIGH = { __typename: 'OpenAiModelWarning' as const, code: 'HIGH_COST' as const, date: null, successor: null, days: null };
const model = (over: Partial<ModelRow> = {}): ModelRow => ({
  id: 'gpt-6-luna',
  kinds: ['CHAT', 'VISION'],
  enabled: false,
  available: true,
  reasoning: true,
  efforts: ['low', 'high'],
  effort: '',
  default_effort: 'low',
  input_per_1m: 0.1,
  output_per_1m: 0.5,
  per_minute: null,
  per_1m_chars: null,
  high_cost: false,
  times_default: null,
  shutdown_date: null,
  successor: null,
  warnings: [],
  default_for: [],
  pinned_in: 0,
  price_source: 'OPENAI',
  context_tokens: 922000,
  released_at: '2026-10-01T00:00:00.000Z',
  updated_by_name: 'Asha',
  ...over,
});
const ASTRA = model({ id: 'gpt-astra', output_per_1m: 40, high_cost: true, times_default: 80, warnings: [HIGH] });

const catalog = (over: Record<string, unknown> = {}) => ({
  configured: true,
  total: 60,
  enabled: 6,
  defaults: DEFAULT_KINDS.map((kind) => ({ kind, model: `${kind}-model`, runs_on: `${kind}-model` })),
  high_input_per_1m: 5,
  high_output_per_1m: 20,
  shutdown_warn_days: 90,
  synced_at: '2026-11-30T09:00:00.000Z',
  price_synced_at: null,
  sync_error: null,
  source_errors: [],
  ...over,
});
const seed = (over: Record<string, unknown> = {}, rows: ModelRow[] = [model(), ASTRA]) => {
  ops.q = { OpenAiModelCatalog: { data: { openAiModelCatalog: catalog(over) } } };
  ops.tableRows = rows;
};
const row = (id: string) => within(screen.getByTestId(`row-${id}`));
const toggle = (id: string) => fireEvent.click(row(id).getByRole('switch', { name: `Offer ${id}` }));
const draw = () => renderWithProviders(<OpenAiModelsPanel />);

beforeEach(() => {
  resetOps();
  h.refetchQueries.mockReset().mockResolvedValue([]);
  h.error.mockReset();
  h.picked = {};
  ops.confirm.mockResolvedValue(true);
  seed();
});

describe('OpenAI section', () => {
  it('opens on the keys and moves to the models', () => {
    renderWithProviders(<OpenAiSection />);
    expect(screen.getByText('keys of OPENAI')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('tab', { name: 'Models' }));
    expect(screen.getByTestId('openai-models-panel')).toBeInTheDocument();
  });
});

describe('the live list', () => {
  it('says how many models are on and when they were read', () => {
    draw();
    expect(screen.getByText('6 switched on of 60 models this key can use')).toBeInTheDocument();
    expect(screen.getByText(/^Models read .+, prices read never$/)).toBeInTheDocument();
  });

  it('reads it again on request', async () => {
    draw();
    fireEvent.click(screen.getByRole('button', { name: 'Fetch from OpenAI' }));
    await waitFor(() => expect(ops.notifySuccess).toHaveBeenCalledWith('Models, prices and efforts are up to date'));
    expect(mutation('SyncOpenAiModels')).toHaveBeenCalled();
    expect(h.refetchQueries).toHaveBeenCalledWith('table');
    expect(h.refetchQueries).toHaveBeenCalledWith(expect.objectContaining({ include: expect.any(Array) }));
  });

  it('reports what could not be read', () => {
    seed({ configured: false, synced_at: null, sync_error: 'HTTP 503', source_errors: ['OpenAI pricing: HTTP 500', 'Effort feed: down'] });
    draw();
    expect(screen.getByText('Add an OpenAI API key under Keys to load its models.')).toBeInTheDocument();
    expect(screen.getByText(/OpenAI could not be read.*HTTP 503/)).toBeInTheDocument();
    expect(screen.getByText(/OpenAI pricing: HTTP 500; Effort feed: down/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Fetch from OpenAI' })).toBeDisabled();
  });

  it('waits for the first read and shows its error', () => {
    ops.q = { OpenAiModelCatalog: { loading: true } };
    const { unmount } = draw();
    expect(screen.queryByTestId('openai-models-panel')).not.toBeInTheDocument();
    unmount();
    ops.q = { OpenAiModelCatalog: { error: new Error('Not allowed') } };
    draw();
    expect(screen.getByText(/Not allowed/)).toBeInTheDocument();
  });

  it('logs a refresh that failed instead of swallowing it', async () => {
    h.refetchQueries.mockImplementation((arg: unknown) => (arg === 'table' ? undefined : Promise.reject(new Error('offline'))));
    draw();
    toggle('gpt-6-luna');
    await waitFor(() => expect(h.error).toHaveBeenCalledWith('useModelActions', 'refresh', { reason: 'offline' }));
  });
});

describe('switches', () => {
  it('offers a model without asking when it is not high cost', async () => {
    draw();
    toggle('gpt-6-luna');
    await waitFor(() => expect(ops.notifySuccess).toHaveBeenCalledWith('gpt-6-luna is switched on'));
    expect(ops.confirm).not.toHaveBeenCalled();
    expect(mutation('SetOpenAiModelEnabled')).toHaveBeenCalledWith({ variables: { model: 'gpt-6-luna', enabled: true } });
  });

  it('warns before a high cost model is offered, and stops when refused', async () => {
    ops.confirm.mockResolvedValueOnce(false);
    draw();
    toggle('gpt-astra');
    await waitFor(() => expect(ops.confirm).toHaveBeenCalledWith(expect.objectContaining({ title: 'gpt-astra is a high cost model', message: expect.stringContaining('80 times the default model') })));
    expect(mutation('SetOpenAiModelEnabled')).not.toHaveBeenCalled();
    toggle('gpt-astra');
    await waitFor(() => expect(mutation('SetOpenAiModelEnabled')).toHaveBeenCalled());
  });

  it('says what happens to the places that name a model before it is switched off', async () => {
    seed({}, [model({ enabled: true, pinned_in: 3 }), model({ id: 'gpt-free', enabled: true })]);
    ops.confirm.mockResolvedValueOnce(false);
    draw();
    toggle('gpt-6-luna');
    await waitFor(() => expect(ops.confirm).toHaveBeenCalledWith(expect.objectContaining({ message: '3 places name this model. They will run on the default model instead.' })));
    expect(mutation('SetOpenAiModelEnabled')).not.toHaveBeenCalled();
    toggle('gpt-free');
    await waitFor(() => expect(ops.notifySuccess).toHaveBeenCalledWith('gpt-free is switched off'));
    expect(ops.confirm).toHaveBeenCalledTimes(1);
  });

  it('locks a default on and a closed model off', () => {
    seed({}, [model({ enabled: true, default_for: ['CHAT'] }), model({ id: 'gpt-old', available: false })]);
    draw();
    expect(row('gpt-6-luna').getByRole('switch')).toBeDisabled();
    expect(row('gpt-6-luna').getByText('Default: Text')).toBeInTheDocument();
    expect(row('gpt-old').getByRole('switch')).toBeDisabled();
  });

  it('shows why a save was refused', async () => {
    mutation('SetOpenAiModelEnabled').mockRejectedValueOnce(new Error('Choose another default first.'));
    draw();
    toggle('gpt-6-luna');
    await waitFor(() => expect(ops.notifyError).toHaveBeenCalledWith('Choose another default first.'));
  });
});

describe('efforts', () => {
  const pick = (id: string, name: string) => {
    fireEvent.mouseDown(row(id).getByRole('combobox', { name: `Effort of ${id}` }));
    fireEvent.click(within(screen.getByRole('listbox')).getByRole('option', { name }));
  };

  it('saves a low effort without asking', async () => {
    draw();
    pick('gpt-6-luna', 'Low');
    await waitFor(() => expect(mutation('SetOpenAiModelEffort')).toHaveBeenCalledWith({ variables: { model: 'gpt-6-luna', effort: 'low' } }));
    expect(ops.confirm).not.toHaveBeenCalled();
  });

  it('asks before a high one', async () => {
    ops.confirm.mockResolvedValueOnce(false);
    draw();
    pick('gpt-6-luna', 'High');
    await waitFor(() => expect(ops.confirm).toHaveBeenCalledWith(expect.objectContaining({ message: expect.stringContaining('Effort is set to High') })));
    expect(mutation('SetOpenAiModelEffort')).not.toHaveBeenCalled();
  });

  it('has none for a model that does not reason', () => {
    seed({}, [model({ efforts: [], input_per_1m: null })]);
    draw();
    expect(row('gpt-6-luna').queryByRole('combobox')).not.toBeInTheDocument();
    expect(row('gpt-6-luna').getAllByText('—')).toHaveLength(3);
  });
});

describe('defaults', () => {
  it('saves a new default', async () => {
    h.picked = { CHAT: model() };
    draw();
    fireEvent.click(screen.getByRole('button', { name: 'pick Text' }));
    await waitFor(() => expect(mutation('SetOpenAiDefaultModel')).toHaveBeenCalledWith({ variables: { kind: 'CHAT', model: 'gpt-6-luna' } }));
    await waitFor(() => expect(ops.notifySuccess).toHaveBeenCalledWith('gpt-6-luna is now the default'));
  });

  it('asks before a costly one', async () => {
    h.picked = { VISION: ASTRA };
    ops.confirm.mockResolvedValueOnce(false);
    draw();
    fireEvent.click(screen.getByRole('button', { name: 'pick Reading images' }));
    await waitFor(() => expect(ops.confirm).toHaveBeenCalled());
    expect(mutation('SetOpenAiDefaultModel')).not.toHaveBeenCalled();
  });

  it('saves nothing for the model already chosen, or one it knows nothing about', () => {
    h.picked = { CHAT: model({ id: 'CHAT-model' }) };
    draw();
    fireEvent.click(screen.getByRole('button', { name: 'pick Text' }));
    fireEvent.click(screen.getByRole('button', { name: 'pick Deep thinking' }));
    expect(mutation('SetOpenAiDefaultModel')).not.toHaveBeenCalled();
  });

  it('says when OpenAI closed the default and what runs instead', () => {
    seed({ defaults: [{ kind: 'CHAT', model: 'gpt-4o-mini', runs_on: 'gpt-6-luna' }, { kind: 'VISION', model: '', runs_on: '' }] });
    draw();
    expect(screen.getByText('OpenAI closed gpt-4o-mini, so calls run on gpt-6-luna until you choose another default.')).toBeInTheDocument();
    expect(screen.getAllByRole('alert')).toHaveLength(1);
  });
});

describe('the table', () => {
  it('shows every kind, or one of them', () => {
    draw();
    expect(screen.getByTestId('table')).toHaveAttribute('data-filters', '[]');
    fireEvent.click(screen.getByRole('tab', { name: 'Deep thinking' }));
    expect(screen.getByTestId('table')).toHaveAttribute('data-filters', JSON.stringify([{ field: 'kinds', op: 'eq', value: 'REASONING' }]));
  });

  it('marks a high price and names every warning', () => {
    draw();
    expect(row('gpt-astra').getByText('$40.00')).toBeInTheDocument();
    expect(row('gpt-astra').getByText('High cost')).toBeInTheDocument();
    expect(row('gpt-6-luna').getByText('$0.10')).toBeInTheDocument();
  });

  it('answers the export, the filter and the sort with plain values', () => {
    draw();
    const value = (field: string, m: ModelRow) => (h.columns as DuncitColumn<ModelRow>[]).find((c) => c.field === field)?.valueGetter?.(m);
    expect(value('model_id', ASTRA)).toBe('gpt-astra');
    expect(value('enabled', ASTRA)).toBe(false);
    expect(value('efforts', model({ effort: 'high' }))).toBe('High');
    expect(value('efforts', model())).toBe('');
    expect(value('input_per_1m', ASTRA)).toBe(0.1);
    expect(value('output_per_1m', ASTRA)).toBe(40);
    expect(value('output_per_1m', model({ output_per_1m: null }))).toBe('');
    expect(value('input_per_1m', model({ input_per_1m: null }))).toBe('');
    expect(value('warnings', ASTRA)).toContain('High cost');
    expect(value('kinds', ASTRA)).toBe('Text, Reading images');
    expect(value('context_tokens', ASTRA)).toBe(922000);
    expect(value('context_tokens', model({ context_tokens: null }))).toBe('');
    expect(value('shutdown_date', model())).toBe('');
    expect(value('shutdown_date', model({ shutdown_date: '2027-01-14' }))).toContain('2027');
    expect(value('released_at', model())).toContain('2026');
    expect(value('price_source', model())).toBe('OpenAI pricing page');
    expect(value('price_source', model({ price_source: 'FEED' }))).toBe('Public price feed');
    expect(value('updated_by_name', model())).toBe('Asha');
    expect(value('updated_by_name', model({ updated_by_name: null }))).toBe('');
  });
});

describe('cost warnings', () => {
  const type = (label: RegExp, value: string) => fireEvent.change(screen.getByRole('spinbutton', { name: label }), { target: { value } });
  const save = () => fireEvent.click(screen.getByRole('button', { name: 'Save' }));

  it('saves the marks', async () => {
    draw();
    expect(screen.getByRole('spinbutton', { name: /High input price/ })).toHaveAccessibleDescription('A model whose input price is this or more is marked high cost.');
    expect(screen.getByRole('spinbutton', { name: /High output price/ })).toHaveAccessibleDescription('A model whose output price is this or more is marked high cost.');
    expect(screen.getByRole('spinbutton', { name: /days before a model closes/ })).toHaveAccessibleDescription(
      'A model is flagged as closing soon once its shutdown date is this many days away or fewer.',
    );
    type(/High output price/, '12');
    save();
    await waitFor(() => expect(mutation('UpdateOpenAiModelLimits')).toHaveBeenCalledWith({ variables: { input: { high_input_per_1m: 5, high_output_per_1m: 12, shutdown_warn_days: 90 } } }));
    await waitFor(() => expect(ops.notifySuccess).toHaveBeenCalledWith('Cost warnings saved'));
    expect(h.refetchQueries).toHaveBeenCalledWith('table');
  });

  it('refuses a mark out of range', async () => {
    draw();
    type(/days before a model closes/, '0');
    save();
    expect(await screen.findByText('Between 1 and 365')).toBeInTheDocument();
    expect(mutation('UpdateOpenAiModelLimits')).not.toHaveBeenCalled();
  });

  it('shows a failed save', async () => {
    mutation('UpdateOpenAiModelLimits').mockRejectedValueOnce(new Error('offline'));
    draw();
    type(/days before a model closes/, '30');
    save();
    await waitFor(() => expect(ops.notifyError).toHaveBeenCalledWith('offline'));
  });

  it('checks every field the way the server does', () => {
    const schema = makeCostLimitsSchema(((key: string) => key) as never);
    const bad = (values: unknown) => schema.safeParse(values).error?.issues.map((i) => i.path.join('.')) ?? [];
    const ok = { high_input_per_1m: 5, high_output_per_1m: 20, shutdown_warn_days: 90 };
    expect(bad(ok)).toEqual([]);
    expect(bad({ ...ok, high_input_per_1m: 0 })).toEqual(['high_input_per_1m']);
    expect(bad({ ...ok, high_output_per_1m: 10_001 })).toEqual(['high_output_per_1m']);
    expect(bad({ ...ok, shutdown_warn_days: 1.5 })).toEqual(['shutdown_warn_days']);
    expect(bad({ ...ok, shutdown_warn_days: 366 })).toEqual(['shutdown_warn_days']);
    expect(bad({ ...ok, high_input_per_1m: 'many' })).toEqual(['high_input_per_1m']);
  });
});

describe('kinds', () => {
  it('names every kind, and what runs on each default, in its own words', () => {
    const echo = ((key: string) => key) as never;
    expect(new Set(TABLE_KINDS.map((kind) => kindLabel(kind, echo))).size).toBe(TABLE_KINDS.length);
    expect(new Set(DEFAULT_KINDS.map((kind) => kindHint(kind, echo))).size).toBe(DEFAULT_KINDS.length);
  });
});
