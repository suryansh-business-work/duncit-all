import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import NodeInspector from '../src/builder/inspector/NodeInspector';
import ExitConnections from '../src/builder/inspector/ExitConnections';
import ExitHandles from '../src/builder/nodes/ExitHandles';
import type { ExitMap } from '../src/builder/inspector/config-props';
import type { CanvasNode } from '../src/graph-io';
import type { AutomationOptions } from '../src/types';
import { renderWithProviders } from './testkit';
import { OPENWA_KINDS, OPTIONS, en, label, node } from './automation-fixtures';

type Spy = (id: string, config: Record<string, unknown>, exitMap?: ExitMap) => void;

/** One step in the inspector, its config held like the builder holds it. */
function Harness({ initial, options = OPTIONS, spy }: Readonly<{ initial: CanvasNode; options?: AutomationOptions; spy?: Spy }>) {
  const [current, setCurrent] = useState(initial);
  return (
    <NodeInspector
      node={current}
      nodes={[current]}
      edges={[]}
      channel="WHATSAPP"
      options={options}
      onChange={(id, config, exitMap) => {
        spy?.(id, config, exitMap);
        setCurrent((row) => ({ ...row, data: { ...row.data, config } }));
      }}
      onRemove={vi.fn()}
      onConnect={vi.fn()}
      onDisconnect={vi.fn()}
    />
  );
}

const OPENWA: AutomationOptions = { ...OPTIONS, node_kinds: OPENWA_KINDS, webhook_url: '', whatsapp_configured: true };

const type = (field: string | RegExp, value: string) => fireEvent.change(screen.getByLabelText(field), { target: { value } });
/** A route's keywords field, by its number — the label carries a required star. */
const routeField = (n: number) => new RegExp(String.raw`^${en('ai.automation.inspector.router.route', { n })}\s*\*?$`);

const lastCall = (spy: ReturnType<typeof vi.fn>) => spy.mock.calls.at(-1) as [string, Record<string, unknown>, ExitMap | undefined];

describe('Send a message', () => {
  it('writes the text through and says when it is missing or too long', async () => {
    const spy = vi.fn();
    renderWithProviders(<Harness initial={node('s', 'send_text', { text: '' })} options={OPENWA} spy={spy} />);
    expect(screen.queryByText(en('ai.automation.inspector.bot.notConfigured'))).not.toBeInTheDocument();
    type(label('ai.automation.inspector.text.label'), 'Hi {{contact.name}}');
    await waitFor(() => expect(lastCall(spy)[1]).toEqual({ text: 'Hi {{contact.name}}' }));

    type(label('ai.automation.inspector.text.label'), '   ');
    expect(await screen.findByText(en('ai.automation.inspector.text.required'))).toBeInTheDocument();
    type(label('ai.automation.inspector.text.label'), 'x'.repeat(4097));
    expect(await screen.findByText(en('ai.automation.inspector.text.tooLong', { max: 4096 }))).toBeInTheDocument();
  });

  it('warns while the bot has no number that can send', () => {
    renderWithProviders(<Harness initial={node('s', 'send_text', {})} options={{ ...OPENWA, whatsapp_configured: false }} />);
    expect(screen.getByText(en('ai.automation.inspector.bot.notConfigured'))).toBeInTheDocument();
  });
});

describe('Send media', () => {
  it('starts an unknown kind as an image, and checks the link', async () => {
    const spy = vi.fn();
    renderWithProviders(<Harness initial={node('m', 'send_media', { media_kind: 'GIF' })} options={OPENWA} spy={spy} />);
    expect(screen.getByRole('combobox', { name: en('ai.automation.inspector.media.kind') })).toHaveTextContent(
      en('ai.automation.inspector.media.kinds.IMAGE')
    );
    expect(screen.getByLabelText(en('ai.automation.inspector.media.caption'))).toBeInTheDocument();
    expect(screen.queryByLabelText(en('ai.automation.inspector.media.fileName'))).not.toBeInTheDocument();

    type(label('ai.automation.inspector.media.url'), 'http://insecure.test/a.png');
    expect(await screen.findByText(en('ai.automation.inspector.media.urlInvalid'))).toBeInTheDocument();
    type(label('ai.automation.inspector.media.url'), '{{photo}}');
    await waitFor(() => expect(screen.queryByText(en('ai.automation.inspector.media.urlInvalid'))).not.toBeInTheDocument());
    expect(lastCall(spy)[1]).toMatchObject({ media_kind: 'IMAGE', media_url: '{{photo}}' });
  });

  it('hides the caption for audio and asks a document for its file name', async () => {
    const spy = vi.fn();
    renderWithProviders(
      <Harness initial={node('m', 'send_media', { media_kind: 'AUDIO', media_url: 'https://x.test/a.mp3' })} options={OPENWA} spy={spy} />
    );
    expect(screen.queryByLabelText(en('ai.automation.inspector.media.caption'))).not.toBeInTheDocument();

    fireEvent.mouseDown(screen.getByRole('combobox', { name: en('ai.automation.inspector.media.kind') }));
    fireEvent.click(await screen.findByRole('option', { name: en('ai.automation.inspector.media.kinds.DOCUMENT') }));
    type(en('ai.automation.inspector.media.fileName'), 'Menu.pdf');
    await waitFor(() => expect(lastCall(spy)[1]).toMatchObject({ media_kind: 'DOCUMENT', file_name: 'Menu.pdf' }));
    expect(screen.getByLabelText(en('ai.automation.inspector.media.caption'))).toBeInTheDocument();

    type(en('ai.automation.inspector.media.caption'), 'y'.repeat(1025));
    expect(await screen.findByText(en('ai.automation.inspector.media.captionTooLong', { max: 1024 }))).toBeInTheDocument();
  });
});

describe('Route by keyword', () => {
  const routes = (...keywords: string[]) => keywords.map((value) => ({ keywords: value }));

  it('writes typed keywords and the input to check', async () => {
    const spy = vi.fn();
    renderWithProviders(<Harness initial={node('r', 'keyword_router', { routes: routes('price') })} options={OPENWA} spy={spy} />);
    type(routeField(1), 'price, cost');
    await waitFor(() => expect(lastCall(spy)[1]).toMatchObject({ routes: routes('price, cost') }));
    type(en('ai.automation.inspector.router.input'), '{{message.text}}');
    await waitFor(() => expect(lastCall(spy)[1]).toMatchObject({ input: '{{message.text}}' }));
    type(routeField(1), ' ');
    expect(await screen.findByText(en('ai.automation.inspector.router.keywordsRequired'))).toBeInTheDocument();
  });

  it('adds a route as a new exit, and removes one with the renames its arrows need', async () => {
    const spy = vi.fn();
    renderWithProviders(
      <Harness initial={node('r', 'keyword_router', { input: '', routes: routes('price', 'menu', 'hours') })} options={OPENWA} spy={spy} />
    );
    fireEvent.click(screen.getByRole('button', { name: en('ai.automation.inspector.router.add') }));
    expect(lastCall(spy)).toEqual(['r', { input: '', routes: routes('price', 'menu', 'hours', '') }, undefined]);
    expect(await screen.findByTestId('automation-router-remove-3')).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('automation-router-remove-0'));
    // The renames go out with the removal itself; the form's own write-through after it carries the same routes.
    expect(spy).toHaveBeenCalledWith(
      'r',
      { input: '', routes: routes('menu', 'hours', '') },
      { 'route:0': null, 'route:1': 'route:0', 'route:2': 'route:1', 'route:3': 'route:2' }
    );
    expect(lastCall(spy)[1]).toEqual({ input: '', routes: routes('menu', 'hours', '') });
    await waitFor(() => expect(screen.queryByTestId('automation-router-remove-3')).not.toBeInTheDocument());
    expect(screen.getByLabelText(routeField(1))).toHaveValue('menu');
    expect(screen.getByLabelText(routeField(3))).toHaveValue('');
  });

  it('keeps at least one route and at most ten', () => {
    const { unmount } = renderWithProviders(<Harness initial={node('r', 'keyword_router', { routes: routes('only') })} options={OPENWA} />);
    expect(screen.getByTestId('automation-router-remove-0')).toBeDisabled();
    unmount();

    const ten = routes(...Array.from({ length: 10 }, (_value, index) => `k${index}`));
    renderWithProviders(<Harness initial={node('r', 'keyword_router', { routes: ten })} options={OPENWA} />);
    expect(screen.getByRole('button', { name: en('ai.automation.inspector.router.add') })).toBeDisabled();
  });
});

describe('Hand over to a person', () => {
  it('starts at the default quiet time, writes whole hours and the note', async () => {
    const spy = vi.fn();
    renderWithProviders(<Harness initial={node('h', 'handover', {})} options={OPENWA} spy={spy} />);
    expect(screen.getByText(en('ai.automation.inspector.handover.endsNote'))).toBeInTheDocument();
    expect(screen.getByLabelText(en('ai.automation.inspector.handover.hours'))).toHaveValue(4);
    type(en('ai.automation.inspector.handover.hours'), '12');
    await waitFor(() => expect(lastCall(spy)[1]).toEqual({ hours: 12, note: '' }));
    type(en('ai.automation.inspector.handover.note'), 'Asked for a refund');
    await waitFor(() => expect(lastCall(spy)[1]).toEqual({ hours: 12, note: 'Asked for a refund' }));
  });

  it('says when the hours are out of range', async () => {
    renderWithProviders(<Harness initial={node('h', 'handover', { hours: 2 })} options={OPENWA} />);
    type(en('ai.automation.inspector.handover.hours'), '169');
    expect(await screen.findByText(en('ai.automation.inspector.handover.hoursInvalid', { max: 168 }))).toBeInTheDocument();
  });

  it('draws no exit dot on its card', () => {
    const { container } = renderWithProviders(<ExitHandles exits={[]} config={{ hours: 4 }} color="inherit" />);
    expect(container).toBeEmptyDOMElement();
  });

  it('has no exits: the connections say the flow ends here', () => {
    const step = node('h', 'handover', { hours: 4 });
    renderWithProviders(<ExitConnections node={step} nodes={[step]} edges={[]} onConnect={vi.fn()} onDisconnect={vi.fn()} />);
    expect(screen.getByText(en('ai.automation.builder.endsHere'))).toBeInTheDocument();
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
  });
});

describe('Router exits in the connections', () => {
  it('names each route exit by its keywords, and a blank route by its number', () => {
    const step = node('r', 'keyword_router', { routes: [{ keywords: 'price, cost' }, { keywords: '' }] });
    renderWithProviders(<ExitConnections node={step} nodes={[step]} edges={[]} onConnect={vi.fn()} onDisconnect={vi.fn()} />);
    expect(screen.getByRole('combobox', { name: en('ai.automation.handles.routeKeywords', { n: 1, list: 'price, cost' }) })).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: en('ai.automation.handles.route', { n: 2 }) })).toBeInTheDocument();
    expect(screen.getByTestId('automation-exit-other')).toBeInTheDocument();
  });
});

describe('Trigger on an OpenWA bot', () => {
  it('shows no webhook to copy, since OpenWA numbers need none', () => {
    renderWithProviders(<Harness initial={node('t', 'trigger', { trigger: 'INBOUND_MESSAGE' })} options={{ ...OPENWA, webhook_secret_set: false }} />);
    expect(screen.queryByText(en('ai.automation.inspector.trigger.webhook'))).not.toBeInTheDocument();
    expect(screen.queryByText(en('ai.automation.inspector.trigger.webhookSecretMissing'))).not.toBeInTheDocument();
    expect(screen.getByLabelText(en('ai.automation.inspector.trigger.keywords'))).toBeInTheDocument();
  });
});
