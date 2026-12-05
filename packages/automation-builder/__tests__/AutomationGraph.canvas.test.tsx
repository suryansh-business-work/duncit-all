import { describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import AutomationBuilder from '../src/builder/AutomationBuilder';
import { AUTOMATION_FLOW, AUTOMATION_OPTIONS } from '../src/queries';
import { DRAG_KIND } from '../src/builder/FlowCanvas';
import type { AutomationFlow } from '../src/types';
import { renderWithProviders } from './testkit';
import { answerQuery, resetApollo } from './hooks-mock';
import { OPTIONS, en, flow } from './automation-fixtures';
import { BRANCHING, dropAt } from './graph-harness';

vi.mock('@apollo/client/react', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@apollo/client/react')>()),
  ...(await import('./hooks-mock')).hooks,
}));

describe('Builder canvas with branching steps', () => {
  const mount = () => {
    resetApollo();
    answerQuery(AUTOMATION_FLOW, { data: { automationFlow: BRANCHING } });
    answerQuery(AUTOMATION_OPTIONS, { data: { automationOptions: OPTIONS } });
    return renderWithProviders(<AutomationBuilder channel="WHATSAPP" flowId="F1" basePath="/bots" />);
  };

  it('labels every exit of a branching step on the card', async () => {
    mount();
    const condition = await screen.findByTestId('automation-node-condition');
    expect(condition).toHaveTextContent(en('ai.automation.handles.yes'));
    expect(condition).toHaveTextContent(en('ai.automation.handles.no'));
    const classify = screen.getByTestId('automation-node-ai_classify');
    expect(classify).toHaveTextContent('Sales');
    expect(classify).toHaveTextContent('Help');
    expect(classify).toHaveTextContent(en('ai.automation.handles.other'));
  });

  it('adds a step dropped from the palette, ignoring an unknown payload', async () => {
    mount();
    const canvas = await screen.findByTestId('automation-canvas');
    const pane = canvas.querySelector('.react-flow') as HTMLElement;
    const drop = (kind: string) => dropAt(pane, 400, 300, { getData: (type: string) => (type === DRAG_KIND ? kind : '') });
    drop('not_a_kind');
    expect(screen.queryByTestId('automation-node-http_request')).not.toBeInTheDocument();
    drop('http_request');
    expect(await screen.findByTestId('automation-node-http_request')).toBeInTheDocument();
    fireEvent.dragOver(pane, { dataTransfer: { dropEffect: '' } });
  });

  it('selects the focused step with Enter, so the keyboard reaches the inspector', async () => {
    mount();
    const card = await screen.findByTestId('automation-node-delay');
    const wrapper = card.closest('.react-flow__node') as HTMLElement;
    fireEvent.keyDown(wrapper, { key: 'a' });
    expect(screen.queryByTestId('automation-inspector')).not.toBeInTheDocument();
    fireEvent.keyDown(wrapper, { key: 'Enter' });
    await waitFor(() => expect(screen.getByTestId('automation-inspector')).toBeInTheDocument());
    expect(screen.getByLabelText(en('ai.automation.inspector.delay.amount'))).toHaveValue(1);
  });
});

describe('Builder canvas — pointer and keyboard', () => {
  const mount = (over: Parameters<typeof flow>[0] = BRANCHING) => {
    resetApollo();
    answerQuery(AUTOMATION_FLOW, { data: { automationFlow: flow(over) } });
    answerQuery(AUTOMATION_OPTIONS, { data: { automationOptions: OPTIONS } });
    return renderWithProviders(<AutomationBuilder channel="WHATSAPP" flowId="F1" basePath="/bots" />);
  };

  it('closes the inspector when the empty canvas is clicked', async () => {
    mount();
    fireEvent.click(await screen.findByTestId('automation-node-delay'));
    expect(await screen.findByTestId('automation-inspector')).toBeInTheDocument();
    fireEvent.click(document.querySelector('.react-flow__pane') as HTMLElement);
    await waitFor(() => expect(screen.queryByTestId('automation-inspector')).not.toBeInTheDocument());
    expect(screen.getByTestId('automation-node-delay')).toBeInTheDocument();
  });

  it('deletes the selected step with the Delete key and closes its inspector', async () => {
    mount();
    fireEvent.click(await screen.findByTestId('automation-node-delay'));
    expect(await screen.findByTestId('automation-inspector')).toBeInTheDocument();
    fireEvent.keyDown(document.body, { key: 'Delete', code: 'Delete' });
    fireEvent.keyUp(document.body, { key: 'Delete', code: 'Delete' });
    await waitFor(() => expect(screen.queryByTestId('automation-node-delay')).not.toBeInTheDocument());
    expect(screen.queryByTestId('automation-inspector')).not.toBeInTheDocument();
    expect(screen.getByText(en('ai.automation.builder.unsaved'))).toBeInTheDocument();
  });

  it('places a step dragged from the palette where it is dropped', async () => {
    mount();
    const carried: Record<string, string> = {};
    const dataTransfer = {
      effectAllowed: '',
      setData: (format: string, value: string) => {
        carried[format] = value;
      },
      getData: (format: string) => carried[format] ?? '',
    };
    fireEvent.dragStart(await screen.findByTestId('automation-palette-set_variable'), { dataTransfer });
    expect(carried[DRAG_KIND]).toBe('set_variable');
    expect(dataTransfer.effectAllowed).toBe('move');

    dropAt(document.querySelector('.react-flow') as HTMLElement, 300, 200, dataTransfer);
    const card = await screen.findByTestId('automation-node-set_variable');
    // The canvas sits at the origin with no zoom here, so the drop point is where the step lands.
    expect((card.closest('.react-flow__node') as HTMLElement).style.transform).toBe('translate(300px,200px)');
  });

  it('tints the minimap mask for the colour mode in use', async () => {
    const mask = () => screen.getByTestId('rf__minimap').style.getPropertyValue('--xy-minimap-mask-background-color-props');
    const dark = mount();
    await screen.findByTestId('automation-canvas');
    expect(mask()).toBe('rgba(8, 12, 20, 0.72)');
    dark.unmount();

    localStorage.setItem('duncit_color_mode', 'light');
    mount();
    await screen.findByTestId('automation-canvas');
    expect(mask()).toBe('rgba(226, 232, 240, 0.72)');
  });

  it('still draws the flow when an arrow leaves a step this portal cannot show, or names no exit', async () => {
    mount({
      nodes: [
        ...BRANCHING.nodes,
        // A kind from a newer server: the card is dropped, its arrow stays in the data.
        { id: 'x1', kind: 'send_sms', x: 0, y: 450, data: '{}' },
      ],
      edges: [
        ...BRANCHING.edges,
        { id: 'e4', source: 'x1', source_handle: 'next', target: 'd1' },
        { id: 'e5', source: 'c1', target: 'k1' } as AutomationFlow['edges'][number],
      ],
    });
    expect(await screen.findByTestId('automation-node-condition')).toBeInTheDocument();
    expect(screen.getByTestId('automation-node-delay')).toBeInTheDocument();
    expect(screen.getAllByTestId(/^automation-node-/)).toHaveLength(4);
  });
});
