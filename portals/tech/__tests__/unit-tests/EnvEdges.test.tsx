import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { makeEnvCategoryDef, makeEnvEntry, makeEnvFieldDef } from '../mocks/env-entry.mock';
import ConfigField from '../../src/pages/environment/env-entry/ConfigField';
import EnvEntriesTable from '../../src/pages/environment/EnvEntriesTable';
import EnvEntryForm from '../../src/pages/environment/env-entry/env-entry.form';
import { parseEnvImport } from '../../src/pages/environment/env-io';
import { OPENAI_MODEL_OPTIONS } from '@duncit/shell';
import { renderWithProviders } from '../testkit';

describe('EnvEntriesTable / history action', () => {
  const fetchRows = async () => ({ rows: [makeEnvEntry({ id: 'a', name: 'Default A' })], total: 1 });
  const handlers = { onEdit: vi.fn(), onDelete: vi.fn(), onSetDefault: vi.fn(), onTest: vi.fn() };

  it('offers a history button only when the page can show a history', async () => {
    const { unmount } = render(<EnvEntriesTable fetchRows={fetchRows} refetchRef={{ current: null }} {...handlers} />);
    await screen.findByText('Default A');
    expect(screen.queryByTestId('env-entry-history')).not.toBeInTheDocument();
    unmount();

    const onHistory = vi.fn();
    render(<EnvEntriesTable fetchRows={fetchRows} refetchRef={{ current: null }} {...handlers} onHistory={onHistory} />);
    fireEvent.click(await screen.findByTestId('env-entry-history'));
    expect(onHistory).toHaveBeenCalledWith(expect.objectContaining({ id: 'a' }));
  });
});

describe('EnvEntryForm / provider API link', () => {
  it('links to the provider API documentation when the category has one, and not otherwise', () => {
    const { unmount } = render(
      <EnvEntryForm
        open
        def={makeEnvCategoryDef({ apiDocsUrl: 'https://api.example.test/docs' })}
        initial={null}
        onSubmit={vi.fn()}
        onClose={vi.fn()}
      />,
    );
    expect(screen.getByRole('link', { name: /API documentation/ })).toHaveAttribute('href', 'https://api.example.test/docs');
    unmount();

    render(<EnvEntryForm open def={makeEnvCategoryDef()} initial={null} onSubmit={vi.fn()} onClose={vi.fn()} />);
    expect(screen.queryByRole('link', { name: /API documentation/ })).not.toBeInTheDocument();
  });
});

describe('EnvEntryForm / the OpenAI model', () => {
  const options = {
    request: { query: OPENAI_MODEL_OPTIONS, variables: { kind: 'CHAT' as const } },
    result: { data: { openAiModelOptions: { __typename: 'OpenAiModelOptions', kind: 'CHAT', default_model: 'gpt-6-luna', options: [] } } },
    maxUsageCount: 5,
  };
  const fields = [makeEnvFieldDef({ name: 'model', label: 'Model' }), makeEnvFieldDef({ name: 'base_url', label: 'Base URL' })];

  it('is picked from the models switched on, starting on the default', async () => {
    renderWithProviders(<EnvEntryForm open def={makeEnvCategoryDef({ category: 'OPENAI', label: 'OpenAI', fields })} initial={null} onSubmit={vi.fn()} onClose={vi.fn()} />, { mocks: [options] });
    await waitFor(() => expect(screen.getByRole('combobox', { name: 'Model' })).toHaveValue('Default (gpt-6-luna)'));
    expect(screen.getByRole('textbox', { name: 'Base URL' })).toBeInTheDocument();
  });

  it('shows the model an entry already names', async () => {
    const initial = makeEnvEntry({ category: 'OPENAI', config: [{ __typename: 'EnvConfigPair', key: 'model', value: 'gpt-6.2-sol' }] });
    renderWithProviders(<EnvEntryForm open def={makeEnvCategoryDef({ category: 'OPENAI', label: 'OpenAI', fields })} initial={initial} onSubmit={vi.fn()} onClose={vi.fn()} />, { mocks: [options] });
    await waitFor(() => expect(screen.getByRole('combobox', { name: 'Model' })).toHaveValue('gpt-6.2-sol'));
  });

  it('says what is wrong with it beside it, and does not save', async () => {
    const onSubmit = vi.fn();
    const required = [makeEnvFieldDef({ name: 'model', label: 'Model', validation: { type: 'text', required: true } })];
    renderWithProviders(<EnvEntryForm open def={makeEnvCategoryDef({ category: 'OPENAI', label: 'OpenAI', fields: required })} initial={null} onSubmit={onSubmit} onClose={vi.fn()} />, { mocks: [options] });
    fireEvent.change(screen.getByRole('textbox', { name: /Name|shell.common.name/ }), { target: { value: 'Main' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(screen.getByRole('combobox', { name: 'Model' })).toHaveAttribute('aria-invalid', 'true'));
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('stays a plain field for any other provider', () => {
    renderWithProviders(<EnvEntryForm open def={makeEnvCategoryDef({ category: 'GEMINI', label: 'Gemini', fields })} initial={null} onSubmit={vi.fn()} onClose={vi.fn()} />);
    expect(screen.queryByRole('combobox', { name: 'Model' })).not.toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Model' })).toBeInTheDocument();
  });
});

describe('ConfigField / a boolean with no hint', () => {
  it('draws the switch alone, with nothing for it to be described by', () => {
    const field = makeEnvFieldDef({ name: 'sandbox', label: 'Sandbox mode', bool: true });
    render(<ConfigField field={field} value="true" helperText="" onChange={vi.fn()} onBlur={vi.fn()} onToggleBool={vi.fn()} />);

    const toggle = screen.getByRole('switch', { name: 'Sandbox mode' });
    expect(toggle).not.toHaveAttribute('aria-describedby');
    expect(document.getElementById('config-sandbox-hint')).toBeNull();
  });
});

describe('env import / description', () => {
  it('keeps a description that is text', () => {
    const result = parseEnvImport(JSON.stringify({ entries: [{ name: 'n', category: 'EMAIL', description: 'Primary mailer' }] }));
    if (!('entries' in result)) throw new Error('expected entries');
    expect(result.entries[0].description).toBe('Primary mailer');
  });
});
