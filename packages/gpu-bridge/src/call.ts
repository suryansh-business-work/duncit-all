import { count, record, text } from './util.js';

/** The one tool a portal job calls; a chat client's own MCP call names it too. */
export const RUN_TOOL = 'comfy_run_workflow';
/** A render is not started with less memory free than this unless the job asks for another floor. */
export const DEFAULT_FREE_RAM_MB = 4000;

export interface RunRequest {
  run_id: string;
  /** Not trusted: checked against the allow list before anything is done with it. */
  workflow: unknown;
  output_node: string;
  sampler_node: string;
  min_free_ram_mb: number;
}

/** A job as the server sends it: an MCP `tools/call`. */
export interface ToolCall {
  id: string;
  request: RunRequest;
}

export function readRequest(raw: unknown): RunRequest {
  const item = record(raw);
  return {
    run_id: text(item.run_id),
    workflow: item.workflow,
    output_node: text(item.output_node) || 'save',
    sampler_node: text(item.sampler_node) || 'sampler',
    min_free_ram_mb: typeof item.min_free_ram_mb === 'number' ? count(item.min_free_ram_mb) : DEFAULT_FREE_RAM_MB,
  };
}

/** The job in a sync's answer; null when there is none, or it is not a call to the one tool. */
export function readCall(raw: unknown): ToolCall | null {
  const item = record(raw);
  const params = record(item.params);
  const id = text(item.id);
  if (id === '' || item.method !== 'tools/call' || params.name !== RUN_TOOL) return null;
  return { id, request: readRequest(params.arguments) };
}
