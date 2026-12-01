import type { FlowCanvasProps } from '../../src/canvas/FlowCanvas';
import { summaryLines } from '../../src/canvas/summary';

/**
 * A stand-in for the canvas: React Flow has nothing to measure under jsdom. Each
 * step is a button that selects it, showing what its card would; the probe keeps
 * what the page handed over, so a suite can drop, connect and remove as the
 * canvas does. The real canvas has its own suite.
 *
 * Mount it with: vi.mock('../../../src/canvas/FlowCanvas', () => import('../../mocks/canvas'))
 */
export const DRAG_KIND = 'application/x-duncit-workflow-kind';

export const canvas: { props: FlowCanvasProps | null } = { props: null };

export default function StubCanvas(props: Readonly<FlowCanvasProps>) {
  canvas.props = props;
  return (
    <div data-testid="workflow-canvas" data-full={props.fullScreen}>
      {props.nodes.map((node) => (
        <button key={node.id} type="button" data-testid={`node-${node.id}`} data-live={node.data.live?.status ?? ''} data-exits={node.data.exits.join(',')} data-runs={node.data.stats?.executions ?? 0} onClick={() => props.onSelect(node.id)}>
          {node.data.title || node.id}
          {summaryLines(node.data).join(' ')}
        </button>
      ))}
      <output data-testid="edges">{props.edges.map((edge) => edge.id).join(' ')}</output>
      <button type="button" onClick={() => props.onFullScreen(!props.fullScreen)}>
        full
      </button>
      <button type="button" onClick={() => props.onSelect(null)}>
        nothing
      </button>
    </div>
  );
}
