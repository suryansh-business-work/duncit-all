import { t } from './copy.js';
import { isRecord, isRunId, type Json } from './util.js';

/**
 * The only ComfyUI nodes this computer will ever run for Duncit: the ones the
 * server's `workflow.build.ts` emits, and no other. Checked here as well as
 * there, so nothing that reaches the server (a bug, or somebody who should not
 * be in it) can make this computer load a custom node or write another file.
 */
export const ALLOWED_NODES: readonly string[] = [
  'BasicGuider',
  'BasicScheduler',
  'CLIPLoader',
  'CLIPTextEncode',
  'CheckpointLoaderSimple',
  'CreateVideo',
  'EmptyHunyuanLatentVideo',
  'EmptyLTXVLatentVideo',
  'KSampler',
  'KSamplerSelect',
  'LTXVConditioning',
  'LTXVScheduler',
  'LoraLoaderModelOnly',
  'MiniMaxH3ImageToVideo',
  'ModelSamplingSD3',
  'RandomNoise',
  'SamplerCustom',
  'SamplerCustomAdvanced',
  'SaveVideo',
  'UNETLoader',
  'UnetLoaderGGUF',
  'VAEDecode',
  'VAEDecodeAudio',
  'VAEDecodeTiled',
  'VAELoader',
  'Wan22ImageToVideoLatent',
];

const ALLOWED = new Set(ALLOWED_NODES);
const MAX_NODES = 60;
const MAX_BYTES = 262_144;
const SAVE_NODE = 'SaveVideo';
/** The inputs that name a file ComfyUI opens. */
const FILE_INPUTS = new Set(['unet_name', 'clip_name', 'vae_name', 'ckpt_name', 'lora_name']);
const OUTSIDE = /\.\.|^[/\\]|^[A-Za-z]:/;
const PLAIN = new Set(['string', 'number', 'boolean']);

export interface GraphNode {
  class_type: string;
  inputs: Json;
}
export type Graph = Record<string, GraphNode>;

/** A graph this computer will not run. It is never sent to ComfyUI. */
export class RefusedWorkflow extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'RefusedWorkflow';
  }
}

function refuse(message: string): never {
  throw new RefusedWorkflow(message);
}

const isLink = (value: unknown): value is [string, number] =>
  Array.isArray(value) && value.length === 2 && typeof value[0] === 'string' && Number.isInteger(value[1]);

/** The one place a run may write to, named after the run. */
export const prefixOf = (runId: string): string => `duncit/${runId}`;

function checkInput(id: string, key: string, value: unknown, graph: Json): void {
  if (isLink(value)) {
    if (!Object.hasOwn(graph, value[0])) refuse(t('gpuBridge.refused.reads', { id, from: value[0] }));
    return;
  }
  if (!PLAIN.has(typeof value)) refuse(t('gpuBridge.refused.kind', { id, key }));
  if (FILE_INPUTS.has(key) && OUTSIDE.test(String(value))) refuse(t('gpuBridge.refused.outside', { id }));
}

function checkNode(id: string, raw: unknown, graph: Json, prefix: string): GraphNode {
  if (!isRecord(raw) || typeof raw.class_type !== 'string' || !isRecord(raw.inputs)) return refuse(t('gpuBridge.refused.notNode', { id }));
  const { class_type, inputs } = raw;
  if (!ALLOWED.has(class_type)) refuse(t('gpuBridge.refused.node', { name: class_type }));
  for (const [key, value] of Object.entries(inputs)) checkInput(id, key, value, graph);
  const writes = class_type === SAVE_NODE || Object.hasOwn(inputs, 'filename_prefix');
  if (writes && inputs.filename_prefix !== prefix) refuse(t('gpuBridge.refused.writes', { id, prefix }));
  return { class_type, inputs };
}

/** The workflow, checked whole, or a RefusedWorkflow that says what is wrong with it. */
export function checkWorkflow(raw: unknown, runId: string, outputNode: string): Graph {
  if (!isRunId(runId)) refuse(t('gpuBridge.refused.runId'));
  if (!isRecord(raw)) return refuse(t('gpuBridge.refused.notObject'));
  const entries = Object.entries(raw);
  if (entries.length === 0 || entries.length > MAX_NODES) refuse(t('gpuBridge.refused.count', { max: MAX_NODES }));
  if (JSON.stringify(raw).length > MAX_BYTES) refuse(t('gpuBridge.refused.large'));
  const graph: Graph = Object.fromEntries(entries.map(([id, node]) => [id, checkNode(id, node, raw, prefixOf(runId))]));
  if (Object.values(graph).filter((node) => node.class_type === SAVE_NODE).length !== 1) refuse(t('gpuBridge.refused.saves'));
  if (graph[outputNode]?.class_type !== SAVE_NODE) refuse(t('gpuBridge.refused.output'));
  return graph;
}
