/**
 * The server is the authority on whether a drawn call workflow can be used:
 * one start, every arrow between real nodes, every node reachable, branches
 * that say when to take them, the settings each node type needs, and a size
 * limit. Errors come back per field, the same for the console, the app and MCP.
 */
import { GraphQLError } from 'graphql';
import { parseCallWorkflow, reachableFrom } from '../../callWorkflow.graph';

const at = (x = 0) => ({ x, y: 0 });
const node = (id: string, type: string, data: Record<string, unknown> | null = {}) => ({ id, type, position: at(), data });
const edge = (id: string, source: string, target: string, condition?: string | null) => ({ id, source, target, data: condition === undefined ? null : { condition } });

const graph = () => ({
  nodes: [
    node('s', 'start', null),
    node('ask1', 'ask', { text: 'Are you still hosting events?', label: '' }),
    node('yes', 'action', { action: 'set_lead_stage', stage: 'Qualified' }),
    node('no', 'end', { text: 'Thank you for your time.' }),
  ],
  edges: [edge('e1', 's', 'ask1'), edge('e2', 'ask1', 'yes', 'yes, still hosting'), edge('e3', 'ask1', 'no', 'no'), edge('e4', 'yes', 'no')],
});

const input = (over: Record<string, unknown> = {}) => ({ name: ' Host check ', entry_conditions: 'The host has not answered in a month', graph: graph(), ...over });

/** The field-level errors of a refused save. */
function fieldsOf(value: unknown): { field: string; message: string }[] {
  try {
    parseCallWorkflow(value);
  } catch (error) {
    expect(error).toBeInstanceOf(GraphQLError);
    expect((error as GraphQLError).extensions.code).toBe('BAD_USER_INPUT');
    return (error as GraphQLError).extensions.fields as { field: string; message: string }[];
  }
  throw new Error('expected the save to be refused');
}

describe('parseCallWorkflow — a sound workflow', () => {
  it('keeps what was drawn, trimmed, and drops empty settings and React Flow extras', () => {
    const extra = { ...graph(), nodes: graph().nodes.map((n) => ({ ...n, selected: true, width: 120 })) };
    const clean = parseCallWorkflow(input({ graph: extra, description: null, is_active: false }));
    expect(clean.name).toBe('Host check');
    expect(clean.is_active).toBe(false);
    expect(clean.description).toBeNull();
    expect(clean.graph.nodes[0]).toEqual({ id: 's', type: 'start', position: { x: 0, y: 0 }, data: {} });
    // An empty label is not stored.
    expect(clean.graph.nodes[1]).toEqual({ id: 'ask1', type: 'ask', position: { x: 0, y: 0 }, data: { text: 'Are you still hosting events?' } });
    expect(clean.graph.edges[0]).toEqual({ id: 'e1', source: 's', target: 'ask1', data: {} });
    expect(clean.graph.edges[1].data).toEqual({ condition: 'yes, still hosting' });
  });

  it('accepts a branch back to an earlier node (asking again)', () => {
    const loop = graph();
    loop.edges.push(edge('e5', 'yes', 'ask1', 'they want to hear it again'));
    loop.edges[3] = edge('e4', 'yes', 'no', 'they are done');
    expect(parseCallWorkflow(input({ graph: loop })).graph.edges).toHaveLength(5);
  });
});

describe('parseCallWorkflow — refusals', () => {
  it('needs a name and the words that say when to enter', () => {
    const fields = fieldsOf(input({ name: '  ', entry_conditions: '' }));
    expect(fields).toEqual(
      expect.arrayContaining([
        { field: 'name', message: 'Name is required' },
        { field: 'entry_conditions', message: 'Say when the AI should pick this workflow' },
      ])
    );
  });

  it('refuses an unknown node type, data source or action', () => {
    const bad = graph();
    bad.nodes.push(node('x', 'webhook'), node('d', 'data', { source: 'bank_details' }), node('a', 'action', { action: 'delete_lead' }));
    const fields = fieldsOf(input({ graph: bad })).map((f) => f.field);
    expect(fields).toEqual(expect.arrayContaining(['graph.nodes.4.type', 'graph.nodes.5.data.source', 'graph.nodes.6.data.action']));
  });

  it('caps the size of a drawing and of each text', () => {
    const nodes = Array.from({ length: 61 }, (_, i) => node(`n${i}`, i === 0 ? 'start' : 'end'));
    expect(fieldsOf(input({ graph: { nodes, edges: [edge('e', 'n0', 'n1')] } }))[0].field).toBe('graph.nodes');
    const long = graph();
    long.nodes[1] = node('ask1', 'ask', { text: 'x'.repeat(1001) });
    expect(fieldsOf(input({ graph: long }))[0].field).toBe('graph.nodes.1.data.text');
  });

  it('needs a start and one more node, joined by an arrow', () => {
    expect(fieldsOf(input({ graph: { nodes: [node('s', 'start')], edges: [] } })).map((f) => f.message)).toEqual([
      'A workflow needs a start node and at least one more node',
      'Connect the start node to the first step',
    ]);
  });

  it('needs the setting each node type works from', () => {
    const bad = {
      nodes: [node('s', 'start'), node('a', 'say'), node('b', 'ask'), node('c', 'data'), node('d', 'condition'), node('e', 'action'), node('f', 'action', { action: 'set_lead_stage' })],
      edges: [edge('1', 's', 'a')],
    };
    expect(fieldsOf(input({ graph: bad }))).toEqual([
      { field: 'graph.nodes.1.data.text', message: 'A say node needs the line or goal for the AI' },
      { field: 'graph.nodes.2.data.text', message: 'An ask node needs its question' },
      { field: 'graph.nodes.3.data.source', message: 'A data node needs the source it reads' },
      { field: 'graph.nodes.4.data.text', message: 'A condition node needs what it checks' },
      { field: 'graph.nodes.5.data.action', message: 'An action node needs the action it runs' },
      { field: 'graph.nodes.6.data.stage', message: 'Pick the stage this action moves the lead to' },
    ]);
  });

  it('refuses ids used twice', () => {
    const bad = graph();
    bad.nodes.push(node('no', 'end'));
    bad.edges.push(edge('e1', 'ask1', 'no', 'later'));
    expect(fieldsOf(input({ graph: bad }))).toEqual([
      { field: 'graph.nodes.4.id', message: 'The id "no" is used twice' },
      { field: 'graph.edges.4.id', message: 'The id "e1" is used twice' },
    ]);
  });

  it('refuses arrows to or from nothing, into the start, out of an end, or onto their own node', () => {
    const bad = graph();
    bad.edges.push(edge('a', 'ghost', 'no'), edge('b', 'ask1', 'ghost'), edge('c', 'ask1', 's'), edge('d', 'no', 'ask1'), edge('e', 'yes', 'yes'));
    expect(fieldsOf(input({ graph: bad }))).toEqual([
      { field: 'graph.edges.4.source', message: 'No node has the id "ghost"' },
      { field: 'graph.edges.5.target', message: 'No node has the id "ghost"' },
      { field: 'graph.edges.6.target', message: 'No arrow may lead into the start node' },
      { field: 'graph.edges.7.source', message: 'An end node has no arrows out' },
      { field: 'graph.edges.8.target', message: 'An arrow cannot point back at its own node' },
    ]);
  });

  it('needs a condition on every branch of a node with several ways out, and no arrow twice', () => {
    const bad = graph();
    bad.edges[2] = edge('e3', 'ask1', 'no', '  ');
    bad.edges.push(edge('e5', 'yes', 'no'));
    expect(fieldsOf(input({ graph: bad }))).toEqual([
      { field: 'graph.edges.2.data.condition', message: 'Node "ask1" has several branches: say when to take this one' },
      { field: 'graph.edges.3.data.condition', message: 'Node "yes" has several branches: say when to take this one' },
      { field: 'graph.edges.4.data.condition', message: 'Node "yes" has several branches: say when to take this one' },
      { field: 'graph.edges.4', message: 'Two arrows go from "yes" to "no"' },
    ]);
  });

  it('needs exactly one start, and every node reachable from it', () => {
    const two = graph();
    two.nodes.push(node('s2', 'start'));
    expect(fieldsOf(input({ graph: two }))).toEqual([{ field: 'graph.nodes', message: 'A workflow needs exactly one start node (found 2)' }]);
    const none = { nodes: [node('a', 'say', { text: 'hi' }), node('b', 'end')], edges: [edge('1', 'a', 'b')] };
    expect(fieldsOf(input({ graph: none }))[0].message).toBe('A workflow needs exactly one start node (found 0)');
    const orphan = graph();
    orphan.nodes.push(node('lost', 'say', { text: 'Nobody gets here' }));
    expect(fieldsOf(input({ graph: orphan }))).toEqual([{ field: 'graph.nodes.4', message: 'Node "lost" cannot be reached from the start' }]);
  });
});

describe('reachableFrom', () => {
  it('follows arrows, round circles too, without visiting a node twice', () => {
    const edges = [
      { source: 'a', target: 'b' },
      { source: 'b', target: 'a' },
      { source: 'b', target: 'c' },
      { source: 'x', target: 'y' },
    ];
    expect([...reachableFrom('a', edges)].sort()).toEqual(['a', 'b', 'c']);
  });
});
