import { beforeAll, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, within } from '@testing-library/react';
import FlowCanvas, { DRAG_KIND, type FlowCanvasProps } from '../../../src/canvas/FlowCanvas';
import { liveStates, toCanvasEdge, toCanvasNode, type LiveState } from '../../../src/canvas/graph';
import { EDGES, flowNode, NODES, stats, step, STEPS } from '../../mocks/fixtures';
import { renderPage } from '../../testkit';

beforeAll(() => {
  // React Flow measures its nodes; jsdom lays nothing out.
  globalThis.ResizeObserver ??= class {
    observe = () => undefined;
    unobserve = () => undefined;
    disconnect = () => undefined;
  } as unknown as typeof ResizeObserver;
  (globalThis as { DOMMatrixReadOnly?: unknown }).DOMMatrixReadOnly ??= class {
    m22 = 1;
  };
});

const NOT_RUN: LiveState = { status: 'NOT_RUN', times: 0, ms: 0, noOutput: false, message: '' };

function draw(over: Partial<FlowCanvasProps> = {}) {
  const props: FlowCanvasProps = { nodes: NODES.map(toCanvasNode), edges: EDGES.map(toCanvasEdge), selectedId: null, fullScreen: false, onFullScreen: vi.fn(), onSelect: vi.fn(), ...over };
  renderPage(<FlowCanvas {...props} />);
  return props;
}

describe('the canvas', () => {
  it('draws each step with its kind, its words and whether it ran', () => {
    const nodes = NODES.map(toCanvasNode).map((node) => (node.id === 'plan' ? { ...node, data: { ...node.data, stats: stats() } } : node));
    draw({ nodes });
    const card = screen.getByTestId('workflow-node-ai_compose');
    expect(card).toHaveTextContent('Write the plan');
    expect(card).toHaveTextContent('Plan 7 posts');
    expect(card).toHaveTextContent('9');
    expect(card).toHaveTextContent('4.2 s');
    expect(screen.getByTestId('workflow-node-tool')).toHaveTextContent('Has not run yet');
    expect(screen.getByTestId('workflow-node-start')).toHaveTextContent('Where every run begins');
  });

  it('draws a decision as a diamond with its question and its exits', () => {
    draw();
    const diamond = screen.getByTestId('workflow-node-ai_decision');
    expect(diamond).toHaveTextContent('Good enough?');
    expect(diamond).toHaveTextContent('Go on');
    expect(diamond).toHaveTextContent('again');
  });

  it('a note has no foot and no exits, and an unnamed step is called by its kind', () => {
    draw({ nodes: [toCanvasNode(flowNode('n', 'note', { exits: [], config_json: '{"text":"Ask first"}' })), toCanvasNode(flowNode('d', 'ai_decision', { exits: [] }))], edges: [] });
    expect(screen.getByTestId('workflow-node-note')).toHaveTextContent('Ask first');
    expect(screen.getByTestId('workflow-node-note')).not.toHaveTextContent('Has not run yet');
    expect(screen.getByTestId('workflow-node-ai_decision')).toHaveTextContent('AI decides');
  });

  it('says what is wrong with a step', () => {
    const broken = (id: string, kind: string, level: 'ERROR' | 'WARNING') => {
      const node = toCanvasNode(flowNode(id, kind));
      return { ...node, data: { ...node.data, issues: [{ node_id: id, field: '', level, message: `${id} needs a tool` }] } };
    };
    draw({ nodes: [broken('a', 'tool', 'ERROR'), broken('b', 'ai_decision', 'ERROR'), broken('c', 'loop', 'WARNING')], edges: [] });
    expect(screen.getByLabelText('a needs a tool')).toBeInTheDocument();
    expect(screen.getByLabelText('b needs a tool')).toBeInTheDocument();
    expect(screen.getByLabelText('c needs a tool')).toBeInTheDocument();
  });

  it('shows a run: what is done, what is going, what waits, what broke and what was left out', () => {
    const states = liveStates([
      ...STEPS.slice(0, 2),
      step({ id: 'p', key: 'pick', node_id: 'pick', status: 'RUNNING', finished_at: null }),
      step({ id: 'w', key: 'wait', node_id: 'wait', status: 'WAITING' }),
      step({ id: 'x', key: 'bad', node_id: 'bad', status: 'FAILED', error_message: 'Refused' }),
      step({ id: 's', key: 'skip', node_id: 'skip', status: 'SKIPPED' }),
    ]);
    const nodes = [...NODES, flowNode('wait', 'approval'), flowNode('bad', 'tool', { title: 'Broken' }), flowNode('skip', 'notify')].map(toCanvasNode).map((node) => ({ ...node, data: { ...node.data, live: states.get(node.id) ?? NOT_RUN } }));
    draw({ nodes, taken: new Set(['start:next:plan', 'plan:next:pick']), active: new Set(['pick']) });
    expect(within(screen.getByTestId('workflow-node-ai_compose')).getByLabelText('Done')).toBeInTheDocument();
    expect(within(screen.getByTestId('workflow-node-ai_decision')).getByLabelText('Running')).toBeInTheDocument();
    expect(within(screen.getByTestId('workflow-node-approval')).getByLabelText('Waiting')).toBeInTheDocument();
    expect(within(screen.getByTestId('workflow-node-notify')).getByLabelText('Skipped')).toBeInTheDocument();
    expect(screen.getByText('Broken').closest('[data-testid]')).toHaveTextContent('Broken');
    expect(screen.getAllByLabelText('Failed')).toHaveLength(1);
    expect(screen.getAllByLabelText('Not run')).toHaveLength(1);
  });

  it('selects a step by a press or by Enter, and nothing by the empty canvas', () => {
    const { onSelect } = draw();
    const node = screen.getByTestId('workflow-node-tool').closest<HTMLElement>('.react-flow__node')!;
    fireEvent.click(node);
    expect(onSelect).toHaveBeenLastCalledWith('save');
    fireEvent.keyDown(screen.getByTestId('workflow-node-ai_compose').closest<HTMLElement>('.react-flow__node')!, { key: 'Enter' });
    expect(onSelect).toHaveBeenLastCalledWith('plan');
    fireEvent.keyDown(node, { key: 'a' });
    expect(onSelect).toHaveBeenCalledTimes(2);
    fireEvent.click(document.querySelector('.react-flow__pane')!);
    expect(onSelect).toHaveBeenLastCalledWith(null);
  });

  it('takes a step dropped from the palette, and only one', () => {
    const edit = { onNodesChange: vi.fn(), onEdgesChange: vi.fn(), onConnect: vi.fn(), onDropKind: vi.fn() };
    draw({ edit });
    const pane = screen.getByTestId('workflow-canvas').querySelector('.react-flow')!;
    const data = (kind: string) => ({ dataTransfer: { getData: (type: string) => (type === DRAG_KIND ? kind : ''), dropEffect: '' } });
    fireEvent.dragOver(pane, data('tool'));
    fireEvent.drop(pane, data('tool'));
    expect(edit.onDropKind).toHaveBeenCalledWith('tool', expect.objectContaining({ x: expect.any(Number), y: expect.any(Number) }));
    fireEvent.drop(pane, data(''));
    expect(edit.onDropKind).toHaveBeenCalledTimes(1);
  });

  it('goes full screen and back by its controls', () => {
    const { onFullScreen } = draw();
    fireEvent.click(screen.getByRole('button', { name: 'Full screen' }));
    expect(onFullScreen).toHaveBeenCalledWith(true);
    fireEvent.click(screen.getByRole('button', { name: 'Zoom in' }));
    fireEvent.click(screen.getByRole('button', { name: 'Zoom out' }));
    fireEvent.click(screen.getByRole('button', { name: 'Show everything' }));
    expect(screen.getByTestId('workflow-canvas')).toBeInTheDocument();
  });
});
