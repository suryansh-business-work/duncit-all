import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, renderHook, screen, waitFor, within } from '@testing-library/react';
import { notifySuccess } from '@duncit/dialogs';
import ExitConnections from '../src/builder/inspector/ExitConnections';
import { triggerSchema, type TriggerValues } from '../src/builder/inspector/schemas';
import { useNodeForm } from '../src/builder/inspector/useNodeForm';
import { renderWithProviders } from './testkit';
import { en, node } from './automation-fixtures';
import { Harness } from './inspector-harness';

vi.mock('@duncit/dialogs', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/dialogs')>()),
  notifySuccess: vi.fn(),
}));

beforeEach(() => {
  vi.mocked(notifySuccess).mockClear();
});

describe('NodeInspector — shell', () => {
  it('asks for a step when none is selected', () => {
    renderWithProviders(<Harness initial={[node('a', 'delay')]} selectedId={null} />);
    expect(screen.getByText(en('ai.automation.builder.inspectorEmpty'))).toBeInTheDocument();
    expect(screen.queryByTestId('automation-inspector')).not.toBeInTheDocument();
  });

  it('locks the trigger against deletion and lists what the server said is wrong', () => {
    const onRemove = vi.fn();
    renderWithProviders(
      <Harness initial={[node('t', 'trigger', { trigger: 'MANUAL' }, ['Pick a trigger'])]} onRemove={onRemove} />
    );
    expect(screen.getByText('Pick a trigger')).toBeInTheDocument();
    expect(screen.getByTestId('automation-inspector-delete')).toBeDisabled();
    expect(onRemove).not.toHaveBeenCalled();
  });

  it('deletes a non-trigger step', () => {
    const onRemove = vi.fn();
    renderWithProviders(<Harness initial={[node('d', 'delay', { amount: 1, unit: 'HOURS' })]} onRemove={onRemove} />);
    fireEvent.click(screen.getByTestId('automation-inspector-delete'));
    expect(onRemove).toHaveBeenCalledWith('d');
  });
});

describe('NodeInspector — exits and variables', () => {
  it('wires and clears an exit from its select', async () => {
    const onConnect = vi.fn();
    const onDisconnect = vi.fn();
    renderWithProviders(
      <Harness
        initial={[node('c', 'condition', { variable: 'message.text', operator: 'contains', value: 'x' }), node('b', 'delay', { amount: 1, unit: 'DAYS' })]}
        onConnect={onConnect}
        onDisconnect={onDisconnect}
        edgeHandle="yes"
      />
    );
    // Two exits for a condition, and only the other step is offered as a target.
    // "Yes" already leads to the other step; "No" leads nowhere yet.
    const yes = within(screen.getByTestId('automation-exit-yes'));
    expect(yes.getByRole('combobox')).toHaveTextContent(en('ai.automation.kinds.delay'));
    fireEvent.mouseDown(yes.getByRole('combobox'));
    fireEvent.click(await screen.findByRole('option', { name: en('ai.automation.builder.notConnected') }));
    expect(onDisconnect).toHaveBeenCalledWith('c', 'yes');

    fireEvent.mouseDown(within(screen.getByTestId('automation-exit-no')).getByRole('combobox'));
    fireEvent.click(await screen.findByRole('option', { name: new RegExp(en('ai.automation.kinds.delay')) }));
    expect(onConnect).toHaveBeenCalledWith('c', 'no', 'b');
  });

  it('copies a variable token, and offers the channel, stored and profile variables once each', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    renderWithProviders(
      <Harness
        channel="EMAIL"
        initial={[
          node('d', 'delay'),
          node('a', 'ai_compose', { output_var: 'reply' }),
          node('h', 'http_request', { output_var: 'reply' }),
          node('s', 'set_variable', { name: 'plan' }),
          node('k', 'ai_classify', { labels: ['a', 'b'] }),
        ]}
      />
    );
    expect(screen.getByText('{{message.subject}}')).toBeInTheDocument();
    expect(screen.getByText('{{contact.email}}')).toBeInTheDocument();
    expect(screen.queryByText('{{contact.phone}}')).not.toBeInTheDocument();
    expect(screen.getAllByText('{{reply}}')).toHaveLength(1);
    expect(screen.getByText('{{plan}}')).toBeInTheDocument();
    expect(screen.getByText('{{intent}}')).toBeInTheDocument();
    expect(screen.getByText('{{user.city}}')).toBeInTheDocument();

    fireEvent.click(screen.getByText('{{plan}}'));
    await waitFor(() => expect(writeText).toHaveBeenCalledWith('{{plan}}'));
    await waitFor(() => expect(notifySuccess).toHaveBeenCalledWith(en('ai.automation.builder.copied', { name: '{{plan}}' })));
  });
});

describe('ExitConnections', () => {
  it('reads an arrow with no exit name as the step’s "next" exit', () => {
    const steps = [node('a', 'delay', { amount: 1, unit: 'HOURS' }), node('b', 'http_request', { url: 'https://x.test' })];
    renderWithProviders(
      <ExitConnections node={steps[0]} nodes={steps} edges={[{ id: 'e1', source: 'a', target: 'b' }]} onConnect={vi.fn()} onDisconnect={vi.fn()} />
    );
    const next = within(screen.getByTestId('automation-exit-next')).getByRole('combobox');
    expect(next).toHaveTextContent(en('ai.automation.kinds.http_request'));
    expect(next).toHaveTextContent('https://x.test');
  });
});

describe('useNodeForm', () => {
  it('resets to another step’s settings without reporting it as an edit, then reports a real one', () => {
    const onChange = vi.fn();
    const schema = triggerSchema();
    const { result, rerender } = renderHook(
      ({ id, values }) => useNodeForm(id, schema, values, onChange),
      { initialProps: { id: 't1', values: { trigger: 'MANUAL', keywords: '', mailbox: '' } as TriggerValues } }
    );
    rerender({ id: 't2', values: { trigger: 'INBOUND_MESSAGE', keywords: 'hi', mailbox: '' } });
    expect(result.current.getValues()).toEqual({ trigger: 'INBOUND_MESSAGE', keywords: 'hi', mailbox: '' });
    expect(onChange).not.toHaveBeenCalled();

    act(() => result.current.setValue('keywords', 'hi, hello'));
    expect(onChange).toHaveBeenCalledWith({ trigger: 'INBOUND_MESSAGE', keywords: 'hi, hello', mailbox: '' });
  });
});
