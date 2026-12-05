import { useState } from 'react';
import { vi } from 'vitest';
import { fireEvent, screen } from '@testing-library/react';
import NodeInspector from '../src/builder/inspector/NodeInspector';
import type { CanvasNode } from '../src/graph-io';
import type { AutomationChannel, AutomationOptions } from '../src/types';
import { OPTIONS } from './automation-fixtures';

interface HarnessProps {
  initial: CanvasNode[];
  channel?: AutomationChannel;
  options?: AutomationOptions;
  onChangeSpy?: (id: string, config: Record<string, unknown>) => void;
  onRemove?: (id: string) => void;
  onConnect?: (source: string, handle: string, target: string) => void;
  onDisconnect?: (source: string, handle: string) => void;
  selectedId?: string | null;
  edgeHandle?: string;
}

/** Holds the canvas like the builder does, so an edit in the inspector flows back into it. */
export function Harness({ initial, channel = 'WHATSAPP', options = OPTIONS, selectedId, ...spies }: Readonly<HarnessProps>) {
  const [nodes, setNodes] = useState(initial);
  const target = selectedId === undefined ? initial[0].id : selectedId;
  const selected = nodes.find((candidate) => candidate.id === target) ?? null;
  return (
    <NodeInspector
      node={selected}
      nodes={nodes}
      edges={[{ id: 'e1', source: initial[0].id, sourceHandle: spies.edgeHandle ?? 'next', target: 'b' }]}
      channel={channel}
      options={options}
      onChange={(id, config) => {
        spies.onChangeSpy?.(id, config);
        setNodes((current) => current.map((row) => (row.id === id ? { ...row, data: { ...row.data, config } } : row)));
      }}
      onRemove={spies.onRemove ?? vi.fn()}
      onConnect={spies.onConnect ?? vi.fn()}
      onDisconnect={spies.onDisconnect ?? vi.fn()}
    />
  );
}

export const type = (label: string | RegExp, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });

export const lastConfig = (spy: ReturnType<typeof vi.fn>) => spy.mock.calls.at(-1)?.[1] as Record<string, unknown>;
