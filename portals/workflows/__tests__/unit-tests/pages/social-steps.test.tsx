import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { canvas } from '../../mocks/canvas';
import { catalog, flowNode, stats, tool, workflow } from '../../mocks/fixtures';
import { renderPage } from '../../testkit';

vi.mock('../../../src/canvas/FlowCanvas', () => import('../../mocks/canvas'));

import BuilderPage from '../../../src/pages/builder/BuilderPage';

/** The social steps and the trigger of Start in the builder: found in the palette, each showing only the settings that count. */

const START_BOOST = 'marketing_start_social_boost';

async function open(nodes = [flowNode('start', 'start')]) {
  const asked: unknown[] = [];
  const view = renderPage(<BuilderPage />, {
    answers: {
      Workflow: () => ({ workflow: workflow({ nodes, edges: [] }) }),
      WorkflowNodeKinds: () => ({ workflowNodeKinds: catalog }),
      WorkflowNodeStats: () => ({ workflowNodeStats: [stats()] }),
      WorkflowTool: ({ name }) => {
        asked.push(name);
        return { workflowTool: tool({ name: String(name), always_asks: false }) };
      },
    },
    at: '/workflows/w1',
    path: '/workflows/:workflowId',
  });
  await screen.findByTestId('workflow-builder');
  return { view, asked };
}

const select = (id: string) => fireEvent.click(screen.getByTestId(`node-${id}`));
const shows = (label: string) => screen.queryByLabelText(new RegExp(`^${label}`)) !== null;
const choose = (label: string, option: string) => {
  fireEvent.mouseDown(screen.getByRole('combobox', { name: label }));
  fireEvent.click(screen.getByRole('option', { name: option }));
};

beforeEach(() => {
  canvas.props = null;
});

describe('Start', () => {
  it('asks where to listen only once it listens, and for chats only on WhatsApp', async () => {
    await open();
    select('start');
    await screen.findByRole('combobox', { name: 'Also starts on' });
    expect([shows('Only with these words'), shows('WhatsApp chats')]).toEqual([false, false]);
    choose('Also starts on', 'whatsapp message');
    await waitFor(() => expect(shows('WhatsApp chats')).toBe(true));
    expect([shows('Only these accounts'), shows('Only with these words'), shows('Most runs an hour')]).toEqual([true, true, true]);
    choose('Also starts on', 'social comment');
    await waitFor(() => expect(shows('WhatsApp chats')).toBe(false));
    expect(shows('Only with these words')).toBe(true);
  });
});

describe('the social steps', () => {
  it('have a group of their own in the palette, and are added from it', async () => {
    await open();
    expect(screen.getByText('Social media')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Add Send on WhatsApp/ }));
    expect(screen.getByTestId('node-whatsapp_send')).toBeInTheDocument();
  });

  it('a WhatsApp message shows a link for a file and answers for a poll', async () => {
    await open([flowNode('start', 'start'), flowNode('say', 'whatsapp_send', { config_json: '{"content":"TEXT"}', tool: 'openwa_message_send_text' })]);
    select('say');
    await screen.findByRole('combobox', { name: 'What to send' });
    expect([shows('Address'), shows('Answers of the poll')]).toEqual([false, false]);
    choose('What to send', 'video');
    await waitFor(() => expect(shows('Address')).toBe(true));
    choose('What to send', 'poll');
    await waitFor(() => expect(shows('Answers of the poll')).toBe(true));
    expect([shows('Address'), shows('More than one answer')]).toEqual([false, true]);
  });

  it('a post shows its time when it is scheduled, and a boost its link when it brings visits', async () => {
    await open([flowNode('start', 'start'), flowNode('post', 'social_post', { config_json: '{"publish":"DRAFT"}' }), flowNode('ad', 'boost_create', { config_json: '{"goal":"REACH"}' })]);
    select('post');
    await screen.findByRole('combobox', { name: 'When it goes out' });
    expect(shows('Date and time')).toBe(false);
    choose('When it goes out', 'schedule');
    await waitFor(() => expect(shows('Date and time')).toBe(true));
    act(() => select('ad'));
    await screen.findByRole('combobox', { name: 'Goal' });
    expect(shows('Link')).toBe(false);
    choose('Goal', 'traffic');
    await waitFor(() => expect(shows('Link')).toBe(true));
  });

  it('starting a boost can be trusted for the tool it was saved with; a step not saved yet has none', async () => {
    const { asked } = await open([flowNode('start', 'start'), flowNode('go', 'boost_switch', { config_json: '{"action":"START"}', tool: START_BOOST })]);
    select('go');
    expect(await screen.findByRole('switch', { name: /without asking/i })).toBeEnabled();
    expect(asked).toEqual([START_BOOST]);
    fireEvent.click(screen.getByRole('button', { name: /Add Send on WhatsApp/ }));
    select('whatsapp_send');
    await screen.findByRole('combobox', { name: 'What to send' });
    expect(screen.queryByRole('switch', { name: /without asking/i })).not.toBeInTheDocument();
  });
});
