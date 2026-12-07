import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import NodeInspector from '../src/builder/inspector/NodeInspector';
import ExitConnections from '../src/builder/inspector/ExitConnections';
import { exitLabel } from '../src/builder/nodes/ExitHandles';
import { summaryOf } from '../src/builder/nodes/node-summary';
import { onboardingActionSchema } from '../src/builder/inspector/bot-schemas';
import { exitsOf, type CanvasNode } from '../src/graph-io';
import { NODE_KINDS } from '../src/node-kinds';
import { ONBOARDING_ACTION_HINT_KEYS, ONBOARDING_ACTION_LABEL_KEYS, offeredExitsOf, onboardingExitsOf } from '../src/onboarding';
import type { Translate } from '../src/i18n';
import type { AutomationOptions } from '../src/types';
import { renderWithProviders } from './testkit';
import { ONBOARDING_ACTIONS, OPENWA_KINDS, OPTIONS, en, label, node } from './automation-fixtures';

const OPENWA: AutomationOptions = { ...OPTIONS, node_kinds: OPENWA_KINDS, onboarding_actions: ONBOARDING_ACTIONS };
const t = ((key: string) => key) as unknown as Translate;

/** One onboarding step in the inspector, its config held like the builder holds it. */
function Harness({ initial, options = OPENWA, spy, others = [] }: Readonly<{ initial: CanvasNode; options?: AutomationOptions; spy?: (config: Record<string, unknown>) => void; others?: CanvasNode[] }>) {
  const [current, setCurrent] = useState(initial);
  return (
    <NodeInspector
      node={current}
      nodes={[...others, current]}
      edges={[]}
      channel="WHATSAPP"
      options={options}
      onChange={(_id, config) => {
        spy?.(config);
        setCurrent((row) => ({ ...row, data: { ...row.data, config } }));
      }}
      onRemove={vi.fn()}
      onConnect={vi.fn()}
      onDisconnect={vi.fn()}
    />
  );
}

const actionSelect = () => screen.getByRole('combobox', { name: label('ai.automation.inspector.onboarding.action') });

describe('the onboarding step’s contract', () => {
  it('draws the exits the server gave the picked action, and Next until one is picked', () => {
    expect(onboardingExitsOf({ action: 'survey_step', exits: ['ask', 'done', 'invalid'] })).toEqual(['ask', 'done', 'invalid']);
    expect(exitsOf('onboarding_action', { action: 'status', exits: ['found', '', 7, 'none'] })).toEqual(['found', 'none']);
    expect(exitsOf('onboarding_action', { action: '', exits: ['ok'] })).toEqual(['next']);
    expect(exitsOf('onboarding_action', { action: 'book' })).toEqual(['next']);
    expect(exitsOf('onboarding_action', { action: 'book', exits: [] })).toEqual(['next']);
    expect(exitsOf('onboarding_action', { action: 42, exits: ['ok'] })).toEqual(['next']);
  });

  it('saves a copy of the exits the server offers for the picked action, and none for one it does not offer', () => {
    const saved = offeredExitsOf(ONBOARDING_ACTIONS, 'pick_kind');
    expect(saved).toEqual(['ok', 'invalid']);
    saved.push('mutated');
    expect(ONBOARDING_ACTIONS[1].exits).toEqual(['ok', 'invalid']);
    expect(offeredExitsOf(ONBOARDING_ACTIONS, 'drop_table')).toEqual([]);
    expect(offeredExitsOf(undefined, 'book')).toEqual([]);
  });

  it('has shipped copy for every action, its hint and every exit an action can take', () => {
    const actions = Object.keys(ONBOARDING_ACTION_LABEL_KEYS);
    expect(actions).toHaveLength(14);
    expect(Object.keys(ONBOARDING_ACTION_HINT_KEYS)).toEqual(actions);
    for (const action of actions) {
      expect(en(ONBOARDING_ACTION_LABEL_KEYS[action])).not.toBe('');
      expect(en(ONBOARDING_ACTION_HINT_KEYS[action])).not.toBe('');
    }
    // Every exit the server's actions use (bot.onboarding.actions.ts) reads in words on the canvas.
    for (const exit of ['next', 'ok', 'invalid', 'none', 'ask', 'done', 'failed', 'found']) {
      expect(exitLabel(exit, {}, (key) => en(key))).not.toBe(exit);
    }
    expect(en(NODE_KINDS.onboarding_action.labelKey)).toBe('Onboarding step');
  });

  it('starts with no action, and its card says which one runs', () => {
    expect(NODE_KINDS.onboarding_action.defaults('WHATSAPP')).toEqual({ action: '' });
    expect(summaryOf('onboarding_action', { action: 'book' }, t)).toBe('ai.automation.inspector.onboarding.actions.book');
    expect(summaryOf('onboarding_action', {}, t)).toBe('ai.automation.summary.pickOnboardingAction');
    expect(summaryOf('onboarding_action', { action: 'toString' }, t)).toBe('ai.automation.summary.pickOnboardingAction');
  });

  it('accepts only an action the server offers', () => {
    const schema = onboardingActionSchema(t, ['book']);
    expect(schema.safeParse({ action: 'book' }).success).toBe(true);
    const refused = schema.safeParse({ action: 'drop_table' });
    expect(refused.success).toBe(false);
    expect(refused.error?.issues[0].message).toBe('ai.automation.inspector.onboarding.actionRequired');
  });
});

describe('the onboarding step in the inspector', () => {
  it('lists exactly the actions the server offers and writes the pick through', async () => {
    const spy = vi.fn();
    renderWithProviders(<Harness initial={node('o', 'onboarding_action', { action: '' })} spy={spy} />);
    expect(screen.getByText(en('ai.automation.inspector.onboarding.actionHint'))).toBeInTheDocument();
    fireEvent.mouseDown(actionSelect());
    const listbox = await screen.findByRole('listbox');
    expect(within(listbox).getAllByRole('option').map((option) => option.textContent)).toEqual(
      ONBOARDING_ACTIONS.map((option) => en(ONBOARDING_ACTION_LABEL_KEYS[option.action]))
    );
    fireEvent.click(within(listbox).getByRole('option', { name: en('ai.automation.inspector.onboarding.actions.book') }));
    // The pick saves the exits the server gave the action, so the canvas draws them without the options query.
    await waitFor(() => expect(spy).toHaveBeenLastCalledWith({ action: 'book', exits: ['ok', 'failed'] }));
  });

  it('shows the picked action’s hint and the values it reads and saves, as tokens', () => {
    renderWithProviders(<Harness initial={node('o', 'onboarding_action', { action: 'book' })} />);
    expect(screen.getByText(en('ai.automation.inspector.onboarding.actionHints.book'))).toBeInTheDocument();
    const reads = screen.getByTestId('onboarding-action-reads');
    expect(within(reads).getByText('{{contact.phone}}')).toBeInTheDocument();
    expect(within(reads).getByText('{{onboarding.requested_at}}')).toBeInTheDocument();
    const writes = screen.getByTestId('onboarding-action-writes');
    expect(within(writes).getByText('{{onboarding.request_no}}')).toBeInTheDocument();
  });

  it('says None for an action that reads nothing', () => {
    renderWithProviders(<Harness initial={node('o', 'onboarding_action', { action: 'list_kinds' })} />);
    expect(within(screen.getByTestId('onboarding-action-reads')).getByText(en('ai.automation.inspector.onboarding.noVariables'))).toBeInTheDocument();
  });

  it('lists an action a newer server offers by its own id, with the general hint, until this build has copy for it', async () => {
    const newer = { action: 'collect_documents', exits: ['ok'], reads: [], writes: [] };
    renderWithProviders(
      <Harness initial={node('o', 'onboarding_action', { action: 'collect_documents' })} options={{ ...OPENWA, onboarding_actions: [...ONBOARDING_ACTIONS, newer] }} />
    );
    expect(screen.getByText(en('ai.automation.inspector.onboarding.actionHint'))).toBeInTheDocument();
    fireEvent.mouseDown(actionSelect());
    const listbox = await screen.findByRole('listbox');
    expect(within(listbox).getByRole('option', { name: 'collect_documents' })).toBeInTheDocument();
  });

  it('offers the picked action’s saved values to every text field', () => {
    const earlier = node('o1', 'onboarding_action', { action: 'pick_kind' });
    renderWithProviders(<Harness initial={node('s', 'send_text', { text: '' })} others={[earlier]} />);
    expect(screen.getByText('{{onboarding.kind_label}}')).toBeInTheDocument();
  });

  it('explains itself when the server offers no onboarding actions', () => {
    renderWithProviders(<Harness initial={node('o', 'onboarding_action', { action: '' })} options={{ ...OPENWA, onboarding_actions: undefined }} />);
    expect(screen.getByText(en('ai.automation.inspector.onboarding.noActions'))).toBeInTheDocument();
    expect(screen.queryByRole('combobox', { name: label('ai.automation.inspector.onboarding.action') })).not.toBeInTheDocument();
  });

  it('draws one connection per exit of the picked action, each by its own name', () => {
    const step = node('o', 'onboarding_action', { action: 'status', exits: ['found', 'none'] });
    renderWithProviders(<ExitConnections node={step} nodes={[step]} edges={[]} onConnect={vi.fn()} onDisconnect={vi.fn()} />);
    expect(screen.getByRole('combobox', { name: en('ai.automation.handles.found') })).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: en('ai.automation.handles.none') })).toBeInTheDocument();
    expect(screen.queryByRole('combobox', { name: en('ai.automation.handles.next') })).not.toBeInTheDocument();
  });
});
