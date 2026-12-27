import type { WorkflowEdge, WorkflowGraph, WorkflowNode } from '../../graph/graph.types';
import { autoLayout, isUnplaced } from '../../graph/layout';
import { defaultConfig, exitsOf, NODE_KINDS, nodeKind, optionRows } from '../../graph/nodeKinds';
import { levelOf, MAIN_SCOPE, topologyOf } from '../../graph/topology';
import { hasErrors, validateGraph, type GraphLookups } from '../../graph/validate';

const node = (id: string, kind: string, config: Record<string, unknown> = {}): WorkflowNode => {
  const meta = nodeKind(kind);
  return { id, kind, title: id, notes: '', config: { ...(meta ? defaultConfig(meta) : {}), ...config }, x: 0, y: 0 };
};
const edge = (source: string, target: string, source_handle = 'next'): WorkflowEdge => ({ id: `${source}:${source_handle}:${target}`, source, source_handle, target });
const graph = (nodes: WorkflowNode[], edges: WorkflowEdge[]): WorkflowGraph => ({ nodes, edges });

const TOOL = { name: 'support_tickets', refusal: null, parameters: { type: 'object', properties: { status: { type: 'string' }, mcp_reason: { type: 'string' } }, required: ['status', 'mcp_reason'] } };
const lookups: GraphLookups = {
  workflowId: 'me',
  tool: (name) => {
    if (name === 'support_tickets') return TOOL;
    return name === 'blocked' ? { ...TOOL, name, refusal: 'The workflow settings block this tool.' } : null;
  },
};
const check = (g: WorkflowGraph, inputs: Parameters<typeof validateGraph>[1] = []) => validateGraph(g, inputs, lookups);
const messages = (g: WorkflowGraph) => check(g).filter((issue) => issue.level === 'ERROR').map((issue) => issue.message);

const good = graph([node('start', 'start'), node('read', 'tool', { tool: 'support_tickets', args: { status: 'OPEN' } }), node('done', 'end')], [edge('start', 'read'), edge('read', 'done')]);

describe('validateGraph', () => {
  it('passes a workflow that can run', () => {
    expect(check(good)).toEqual([]);
    expect(hasErrors(check(good))).toBe(false);
  });

  it('wants exactly one start, connected', () => {
    expect(messages(graph([node('done', 'end')], []))).toContain('Add a Start step.');
    expect(messages(graph([node('a', 'start'), node('b', 'start')], []))).toContain('There can be only one Start.');
    expect(messages(graph([node('start', 'start')], []))).toContain('Connect Start to a step.');
  });

  it('refuses a circle and names the steps on it', () => {
    const circle = graph([...good.nodes, node('again', 'merge')], [...good.edges, edge('read', 'again'), edge('again', 'read')]);
    expect(check(circle).filter((issue) => issue.message.includes('circle')).map((issue) => issue.node_id)).toEqual(expect.arrayContaining(['read', 'again']));
  });

  it('refuses a step of a loop that is also reached from outside', () => {
    const g = graph([node('start', 'start'), node('each', 'loop', { items: '{{input.x}}' }), node('body', 'merge')], [edge('start', 'each'), edge('each', 'body', 'each'), edge('start', 'body')]);
    expect(messages(g).some((message) => message.includes('For each'))).toBe(true);
  });

  it('refuses an exit the step does not have, and an arrow into Start', () => {
    expect(messages(graph(good.nodes, [...good.edges, edge('read', 'done', 'yes')]))).toContain('An arrow leaves by "yes", which this step does not have.');
    expect(messages(graph(good.nodes, [...good.edges, edge('read', 'start')]))).toContain('Nothing can lead into Start.');
    expect(messages(graph(good.nodes, [...good.edges, edge('read', 'ghost')]))).toContain('An arrow leads from or to a step that is not there.');
  });

  it('checks a tool: that it exists, may be used, and gets what it needs and nothing else', () => {
    const withTool = (config: Record<string, unknown>) => messages(graph([node('start', 'start'), node('read', 'tool', config)], [edge('start', 'read')]));
    expect(withTool({ tool: 'nope' })).toContain('There is no tool called nope.');
    expect(withTool({ tool: 'blocked', args: { status: 'OPEN' } })).toContain('The workflow settings block this tool.');
    expect(withTool({ tool: 'support_tickets', args: {} })).toContain('support_tickets needs: status.');
    expect(withTool({ tool: 'support_tickets', args: { status: 'OPEN', other: 1 } })).toContain('support_tickets does not take: other.');
    expect(withTool({ tool: 'support_tickets', args: { status: 'OPEN', mcp_confirm: true } })).toContain('support_tickets does not take: mcp_confirm.');
    expect(withTool({ tool: 'support_tickets', args: { status: 'OPEN' }, undo_tool: 'nope' })).toContain('There is no tool called nope.');
  });

  it('checks every setting by its kind', () => {
    const one = (kind: string, config: Record<string, unknown>) => messages(graph([node('start', 'start'), node('x', kind, config)], [edge('start', 'x')]));
    expect(one('ai_compose', {})).toContain('AI writes: prompt is required.');
    expect(one('delay', { amount: 0 })).toContain('Wait: amount must be 1 or more.');
    expect(one('delay', { amount: 5000 })).toContain('Wait: amount must be 1000 or less.');
    expect(one('delay', { amount: 'soon' })).toContain('Wait: amount must be a number.');
    expect(one('delay', { mode: 'LATER' })).toContain('Wait: mode must be one of FOR, UNTIL.');
    expect(one('condition', { rules: [] })).toContain('Condition: rules is required.');
    expect(one('condition', { rules: [{ left: 'a', operator: 'near', right: 'b' }] })).toContain('Condition: rules has a rule with an unknown comparison.');
    expect(one('condition', { rules: ['x'] })).toContain('Condition: rules needs at least one rule.');
    expect(one('ai_decision', { question: 'q', options: ['x'] })).toContain('AI decides: options needs at least one option.');
    expect(one('ai_decision', { question: 'q', options: [{ key: 'a b' }] })).toContain('AI decides: options has an option whose key is not a name (letters, numbers and _).');
    expect(one('ai_decision', { question: 'q', options: [{ key: 'a' }, { key: 'a' }] })).toContain('AI decides: options has two options with the same key.');
    expect(one('ai_decision', { question: 'q', options: [{ key: 'error' }] })).toContain('AI decides: options uses other, error or empty as a key; those exits are reserved.');
    expect(one('set_variable', { name: 'not a name', value: '1' })).toContain('The name may hold only letters, numbers and _.');
    expect(one('subflow', { workflow_id: 'me' })).toContain('A workflow cannot run itself.');
    expect(one('tool', { tool: 'support_tickets', args: [1] })).toContain('Duncit action: args must be an object.');
    expect(one('ai_agent', { goal: 'x', tools: 'one' })).toContain('AI agent: tools must be a list.');
    expect(one('teleport', {})).toContain('There is no step kind called teleport.');
    expect(messages(graph([node('start', 'start'), node('1x', 'end')], [edge('start', '1x')]))).toContain('Its id must start with a letter and hold only letters, numbers and _.');
    expect(messages(graph([...good.nodes, node('read', 'end')], good.edges))).toContain('Two steps have the same id.');
  });

  it('warns about a reference nothing answers, and never blocks for it', () => {
    const g = graph([node('start', 'start'), node('say', 'ai_compose', { prompt: '{{input.city}} {{steps.done.x}} {{item.a}} {{wrong.b}}' }), node('done', 'end')], [edge('start', 'say'), edge('say', 'done')]);
    const issues = check(g);
    expect(hasErrors(issues)).toBe(false);
    expect(issues.map((issue) => issue.message)).toEqual(
      expect.arrayContaining([
        '{{input.city}}: the workflow has no input called city.',
        '{{steps.done.x}}: no step called done runs before this one.',
        '{{item}} is only there inside a For each.',
        '{{wrong.b}} reads nothing: start with input, steps, vars, event or item.',
      ])
    );
  });

  it('warns about a step nothing leads to, but not about a note', () => {
    expect(check(graph([...good.nodes, node('lost', 'end'), node('memo', 'note')], good.edges)).map((issue) => [issue.node_id, issue.level])).toEqual([['lost', 'WARNING']]);
  });

  it('refuses a drawing that is too big', () => {
    const many = Array.from({ length: 130 }, (_one, index) => node(`n${index}`, 'merge'));
    expect(messages(graph([node('start', 'start'), ...many], [edge('start', 'n0')]))).toContain('A workflow can hold 120 steps at most.');
    const arrows = Array.from({ length: 250 }, () => edge('start', 'read'));
    expect(messages(graph(good.nodes, arrows))).toContain('A workflow can hold 240 arrows at most.');
  });
});

describe('exitsOf', () => {
  it('gives each kind its exits, and the ones its settings add', () => {
    expect(exitsOf('tool', { on_error: 'branch', on_empty: 'branch' })).toEqual(['next', 'empty', 'error']);
    expect(exitsOf('condition', {})).toEqual(['yes', 'no']);
    expect(exitsOf('ai_decision', { options: [{ key: 'a' }, { key: 'b' }], on_error: 'branch' })).toEqual(['a', 'b', 'error']);
    expect(exitsOf('switch', { options: [{ key: 'a' }] })).toEqual(['a', 'other']);
    expect(exitsOf('assert', {})).toEqual(['pass', 'fail']);
    expect(exitsOf('assert', { on_fail: 'stop' })).toEqual(['pass']);
    expect(exitsOf('loop', {})).toEqual(['each', 'done']);
    expect(exitsOf('end', {})).toEqual([]);
    expect(exitsOf('unknown', {})).toEqual(['next']);
  });

  it('has one name per kind, and reads options from anything', () => {
    expect(new Set(NODE_KINDS.map((kind) => kind.kind)).size).toBe(NODE_KINDS.length);
    expect(optionRows('nope')).toEqual([]);
    expect(optionRows([null, { key: ' a ' }])).toEqual([{ key: 'a', label: '', when: '' }]);
  });
});

describe('topologyOf', () => {
  it('puts a nested loop’s steps on the innermost level', () => {
    const g = graph(
      [node('start', 'start'), node('outer', 'loop', { items: 'x' }), node('inner', 'loop', { items: 'x' }), node('deep', 'merge'), node('after', 'merge'), node('end', 'end')],
      [edge('start', 'outer'), edge('outer', 'inner', 'each'), edge('inner', 'deep', 'each'), edge('inner', 'after', 'done'), edge('outer', 'end', 'done')]
    );
    const topology = topologyOf(g);
    expect(Object.fromEntries(topology.scopeOf)).toEqual({ start: MAIN_SCOPE, outer: MAIN_SCOPE, inner: 'outer', deep: 'inner', after: 'outer', end: MAIN_SCOPE });
    expect(topology.tangled.size).toBe(0);
    expect(levelOf(g, topology, 'outer').nodes.map((one) => one.id)).toEqual(['inner', 'after']);
    expect(levelOf(g, topology, MAIN_SCOPE).edges.map((one) => one.id)).toEqual(['start:next:outer', 'outer:done:end']);
  });
});

describe('autoLayout', () => {
  it('places what comes later further right, and only when nothing was placed', () => {
    expect(isUnplaced(good.nodes)).toBe(true);
    const placed = autoLayout(good);
    expect(placed.map((one) => one.x)).toEqual([40, 380, 720]);
    expect(isUnplaced(placed)).toBe(false);
    expect(autoLayout(graph([node('a', 'merge'), node('b', 'merge')], [edge('a', 'b'), edge('b', 'a')])).map((one) => one.x)).toEqual([40, 40]);
  });
});
