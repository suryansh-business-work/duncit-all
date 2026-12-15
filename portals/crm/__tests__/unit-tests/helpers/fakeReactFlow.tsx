import type { ComponentType, DragEvent, KeyboardEvent, MouseEvent, ReactNode } from 'react';

/**
 * A stand-in for `@xyflow/react` (jsdom has no layout, so the real canvas
 * never measures a node or draws an edge). It renders every node with the
 * page's own node type inside the same `.react-flow__node[data-id]` wrapper,
 * and every edge as a `.react-flow__edge[data-id]` with its label, and passes
 * the canvas events through — so the builder's handlers run as written.
 * Use with `vi.mock('@xyflow/react', () => import('../helpers/fakeReactFlow'))`.
 */

interface FakeNode {
  id: string;
  type?: string;
  data: unknown;
  selected?: boolean;
}

interface FakeEdge {
  id: string;
  source: string;
  target: string;
  label?: ReactNode;
  ariaLabel?: string;
  style?: { stroke?: string };
}

interface FakeFlowProps {
  nodes: FakeNode[];
  edges: FakeEdge[];
  nodeTypes: Record<string, ComponentType<{ id: string; data: unknown; selected?: boolean }>>;
  onNodeClick?: (event: MouseEvent, node: FakeNode) => void;
  onEdgeClick?: (event: MouseEvent, edge: FakeEdge) => void;
  onPaneClick?: () => void;
  onDragOver?: (event: DragEvent) => void;
  onDrop?: (event: DragEvent) => void;
  onKeyDown?: (event: KeyboardEvent<HTMLDivElement>) => void;
  'aria-label'?: string;
  children?: ReactNode;
}

export function ReactFlow({ nodes, edges, nodeTypes, onNodeClick, onEdgeClick, onPaneClick, onDragOver, onDrop, onKeyDown, children, ...rest }: FakeFlowProps) {
  return (
    // eslint-disable-next-line jsx-a11y/no-static-element-interactions -- a test double of the canvas
    <div role="application" aria-label={rest['aria-label']} data-testid="fake-flow" onDragOver={onDragOver} onDrop={onDrop} onKeyDown={onKeyDown}>
      <button type="button" onClick={() => onPaneClick?.()}>
        pane
      </button>
      {nodes.map((node) => {
        const NodeType = nodeTypes[node.type ?? ''];
        return (
          // eslint-disable-next-line jsx-a11y/no-static-element-interactions, jsx-a11y/click-events-have-key-events -- a test double of a node wrapper
          <div key={node.id} className="react-flow__node" data-id={node.id} tabIndex={0} onClick={(event) => onNodeClick?.(event, node)}>
            <NodeType id={node.id} data={node.data} selected={node.selected} />
          </div>
        );
      })}
      {edges.map((edge) => (
        // eslint-disable-next-line jsx-a11y/no-static-element-interactions, jsx-a11y/click-events-have-key-events -- a test double of an edge
        <div
          key={edge.id}
          className="react-flow__edge"
          data-id={edge.id}
          data-stroke={edge.style?.stroke}
          aria-label={edge.ariaLabel}
          tabIndex={0}
          onClick={(event) => onEdgeClick?.(event, edge)}
        >
          {edge.label}
        </div>
      ))}
      {children}
    </div>
  );
}

export const ReactFlowProvider = ({ children }: { children: ReactNode }) => <>{children}</>;
export const Background = () => null;
export const Controls = () => null;
export const Handle = ({ type, 'aria-label': label }: { type: string; 'aria-label'?: string }) => <span data-handle={type} aria-label={label} />;
export const Position = { Top: 'top', Bottom: 'bottom', Left: 'left', Right: 'right' } as const;
export const MarkerType = { Arrow: 'arrow', ArrowClosed: 'arrowclosed' } as const;
/** Drops land where the pointer is: the fake viewport has no pan or zoom. */
export const useReactFlow = () => ({ screenToFlowPosition: ({ x, y }: { x: number; y: number }) => ({ x, y }) });
