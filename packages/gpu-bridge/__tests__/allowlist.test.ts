import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ALLOWED_NODES, RefusedWorkflow, checkWorkflow } from '../src/allowlist.js';
import { RUN, workflow } from './fakes/comfy.js';

const check = (graph: unknown, runId = RUN) => checkWorkflow(graph, runId, 'save');
const refusal = (graph: unknown, runId = RUN): string => {
  try {
    check(graph, runId);
  } catch (error) {
    expect(error).toBeInstanceOf(RefusedWorkflow);
    return (error as Error).message;
  }
  throw new Error('It was not refused.');
};

describe('the nodes this computer runs', () => {
  it('are exactly the ones the server writes into a workflow', () => {
    const source = readFileSync(new URL('../../../server/src/modules/ai/videoGen/workflow.build.ts', import.meta.url), 'utf8');
    const emitted = [...source.matchAll(/\bnode\('(\w+)'/g)].map((match) => match[1]);
    expect([...new Set(emitted)].sort()).toEqual([...ALLOWED_NODES].sort());
  });

  it('lets a workflow of the server’s own through, unchanged', () => {
    expect(check(workflow())).toEqual(workflow());
  });
});

describe('a workflow that is refused', () => {
  it('is one with any other node, named so the person can see which', () => {
    const graph = { ...workflow(), x: { class_type: 'ExecutePython', inputs: { code: 'import os' } } };
    expect(refusal(graph)).toBe('This computer does not run the node "ExecutePython".');
  });

  it.each([
    ['another run’s place', 'duncit/00000000-0000-4000-8000-000000000000'],
    ['a parent folder', `duncit/../${RUN}`],
    ['an absolute path', 'C:/Windows/evil'],
    ['a longer name in the same place', `duncit/${RUN}/more`],
    ['nothing at all', undefined],
  ])('is one that saves to %s', (_name, prefix) => {
    const graph = workflow();
    graph.save = { class_type: 'SaveVideo', inputs: { ...graph.save?.inputs, filename_prefix: prefix as unknown } };
    if (prefix === undefined) delete graph.save.inputs.filename_prefix;
    expect(refusal(graph)).toBe(`Node save writes outside duncit/${RUN}.`);
  });

  it('is one where a node that does not save carries a file name', () => {
    const graph = workflow();
    graph.decode = { class_type: 'VAEDecode', inputs: { ...graph.decode?.inputs, filename_prefix: 'duncit/elsewhere' } };
    expect(refusal(graph)).toMatch(/Node decode writes outside/);
  });

  it.each(['../../secrets.safetensors', '/etc/passwd', String.raw`C:\models\x.safetensors`, String.raw`\\share\x`])('is one that loads %s', (name) => {
    const graph = workflow();
    graph.model = { class_type: 'UNETLoader', inputs: { unet_name: name, weight_dtype: 'default' } };
    expect(refusal(graph)).toBe('Node model names a file outside the models folder.');
  });

  it('is one that reads from a node that is not there', () => {
    const graph = workflow();
    graph.decode = { class_type: 'VAEDecode', inputs: { samples: ['nowhere', 0], vae: ['vae', 0] } };
    expect(refusal(graph)).toBe('Node decode reads from nowhere, which is not in the workflow.');
  });

  it('is one with an input that is an object or a list of anything but a link', () => {
    const graph = workflow();
    graph.sampler = { class_type: 'KSampler', inputs: { ...graph.sampler?.inputs, seed: { $run: 1 } } };
    expect(refusal(graph)).toBe('Node sampler has an input (seed) of a kind that is not allowed.');
    graph.sampler = { class_type: 'KSampler', inputs: { seed: ['a', 'b', 'c'] } };
    expect(refusal(graph)).toMatch(/not allowed/);
  });

  it('is one that saves two videos, or none, or ends somewhere else', () => {
    const two = { ...workflow(), again: workflow().save };
    expect(refusal(two)).toBe('A workflow saves exactly one video.');
    const { save: _save, ...none } = workflow();
    expect(refusal(none)).toBe('A workflow saves exactly one video.');
    expect(() => checkWorkflow(workflow(), RUN, 'decode')).toThrow('The workflow does not end in the node its clip is read from.');
  });

  it('is one that is not a workflow', () => {
    expect(refusal(null)).toBe('The workflow is not an object.');
    expect(refusal([])).toBe('The workflow is not an object.');
    expect(refusal({})).toBe('A workflow has 1 to 60 nodes.');
    expect(refusal({ a: 'node' })).toBe('Node a is not a node.');
    expect(refusal({ a: { class_type: 'KSampler' } })).toBe('Node a is not a node.');
    expect(refusal(Object.fromEntries(Array.from({ length: 61 }, (_unused, index) => [`n${index}`, workflow().vae])))).toBe('A workflow has 1 to 60 nodes.');
  });

  it('is one too large to be a clip', () => {
    const graph = workflow();
    graph.positive = { class_type: 'CLIPTextEncode', inputs: { text: 'x'.repeat(300_000), clip: ['clip', 0] } };
    expect(refusal(graph)).toBe('The workflow is too large.');
  });

  it.each(['', 'not-a-uuid', RUN.toUpperCase(), '../../x'])('is one whose run id is %j', (runId) => {
    expect(refusal(workflow(), runId)).toBe('The run id is not a UUID.');
  });
});
