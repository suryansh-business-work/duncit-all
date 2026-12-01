import { randomUUID } from 'node:crypto';
import { createInterface } from 'node:readline';
import type { Readable, Writable } from 'node:stream';
import { RefusedWorkflow } from './allowlist.js';
import { Stopped } from './backoff.js';
import { RUN_TOOL, readRequest } from './call.js';
import type { Comfy } from './comfy.js';
import { t } from './copy.js';
import { FrameSaver, framesRunId } from './frames.js';
import type { Report } from './hardware.js';
import { Journal } from './journal.js';
import type { Progress } from './progress.js';
import { RunFailed, runWorkflow } from './run.js';
import type { Timings } from './timings.js';
import { isRunId, messageOf, record, text, type Json, type Log } from './util.js';
import { VERSION } from './version.js';

/**
 * The bridge as an MCP server on standard input and output, for a chat client
 * on this computer. One JSON-RPC message a line; nothing else is ever written
 * to standard output. `comfy_run_workflow` is the handler the portal's jobs run.
 */

const PROTOCOLS = ['2025-06-18', '2025-03-26', '2024-11-05'];
const CANCEL_TOOL = 'comfy_cancel_run';
const STATUS_TOOL = 'comfy_status';
const runId = () => ({ type: 'string', description: t('gpuBridge.mcp.runId') });

/** Described when they are asked for: the texts may have come from the server by then. */
const tools = () => [
  {
    name: STATUS_TOOL,
    description: t('gpuBridge.mcp.status'),
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    annotations: { readOnlyHint: true },
  },
  {
    name: RUN_TOOL,
    description: t('gpuBridge.mcp.run'),
    inputSchema: {
      type: 'object',
      properties: {
        run_id: runId(),
        workflow: { type: 'object', description: t('gpuBridge.mcp.workflow') },
        output_node: { type: 'string', description: t('gpuBridge.mcp.outputNode') },
        sampler_node: { type: 'string', description: t('gpuBridge.mcp.samplerNode') },
        min_free_ram_mb: { type: 'integer', minimum: 0, description: t('gpuBridge.mcp.freeRam') },
      },
      required: ['run_id', 'workflow'],
      additionalProperties: false,
    },
  },
  {
    name: CANCEL_TOOL,
    description: t('gpuBridge.mcp.cancel'),
    inputSchema: { type: 'object', properties: { run_id: runId() }, required: ['run_id'], additionalProperties: false },
    annotations: { destructiveHint: true },
  },
];

export interface McpDeps {
  comfy: () => Promise<Comfy | null>;
  measure: () => Promise<Report>;
  freeRamMb: () => number;
  frames?: FrameSaver;
  timings: Timings;
  log: Log;
}

type Id = string | number;
type Tool = (args: Json, call: { id: Id; progressToken: unknown }) => Promise<unknown>;

const isId = (value: unknown): value is Id => typeof value === 'string' || typeof value === 'number';
const content = (value: unknown, isError = false) => ({ content: [{ type: 'text', text: typeof value === 'string' ? value : JSON.stringify(value) }], isError });

/** A refusal the chat can read and act on, rather than a protocol error. */
function toolFailure(error: unknown): string {
  if (error instanceof RunFailed) return `${error.code}: ${error.message}`;
  if (error instanceof RefusedWorkflow) return `REFUSED_WORKFLOW: ${error.message}`;
  return error instanceof Stopped ? ['CANCELLED', t('gpuBridge.error.runStopped')].join(': ') : messageOf(error);
}

class McpServer {
  private readonly running = new Map<Id, AbortController>();
  private readonly frames: FrameSaver;
  private readonly tools: Readonly<Record<string, Tool>> = {
    [STATUS_TOOL]: () => this.deps.measure(),
    [RUN_TOOL]: (args, call) => this.render(args, call),
    [CANCEL_TOOL]: (args) => this.cancel(args),
  };

  constructor(
    private readonly deps: McpDeps,
    private readonly write: (message: Json) => void
  ) {
    this.frames = deps.frames ?? new FrameSaver();
  }

  private notifyProgress(token: unknown, progress: Progress): void {
    if (!isId(token)) return;
    this.write({
      jsonrpc: '2.0',
      method: 'notifications/progress',
      params: { progressToken: token, progress: progress.step, ...(progress.steps > 0 ? { total: progress.steps } : {}), message: progress.phase },
    });
  }

  private async render(args: Json, call: { id: Id; progressToken: unknown }): Promise<unknown> {
    const request = readRequest(args);
    const stop = new AbortController();
    this.running.set(call.id, stop);
    const journal = new Journal();
    journal.begin({ id: String(call.id), request });
    let said = '';
    try {
      const { files, fps, renderMs } = await runWorkflow(request, {
        comfy: this.deps.comfy,
        clientId: randomUUID(),
        journal,
        frames: this.frames,
        signal: stop.signal,
        freeRamMb: this.deps.freeRamMb,
        timings: this.deps.timings,
        log: this.deps.log,
        onProgress: (progress) => {
          const now = `${progress.phase} ${progress.step}/${progress.steps}`;
          if (now !== said) this.notifyProgress(call.progressToken, progress);
          said = now;
        },
      });
      return { run_id: request.run_id, ...(fps > 0 ? { frames: files, fps } : files[0]), render_ms: renderMs };
    } catch (error) {
      if (error instanceof Stopped) await this.cancel({ run_id: request.run_id }).catch((failure: unknown) => this.deps.log(messageOf(failure)));
      throw error;
    } finally {
      this.running.delete(call.id);
    }
  }

  private async cancel(args: Json): Promise<unknown> {
    const runId = text(args.run_id);
    if (!isRunId(runId)) throw new Error(t('gpuBridge.refused.runId'));
    const comfy = await this.deps.comfy();
    if (!comfy) throw new Error(t('gpuBridge.error.comfyDown'));
    await Promise.all([comfy.cancel(runId), comfy.cancel(framesRunId(runId))]);
    return { run_id: runId, stopped: true };
  }

  private async callTool(id: Id, params: Json): Promise<Json | null> {
    const tool = this.tools[text(params.name)];
    if (!tool) return { error: { code: -32_602, message: t('gpuBridge.mcp.noTool', { name: text(params.name) }) } };
    try {
      return { result: content(await tool(record(params.arguments), { id, progressToken: record(params._meta).progressToken })) };
    } catch (error) {
      return { result: content(toolFailure(error), true) };
    }
  }

  private async answer(method: string, id: Id, params: Json): Promise<Json | null> {
    if (method === 'initialize') {
      const asked = text(params.protocolVersion);
      const protocolVersion = PROTOCOLS.includes(asked) ? asked : PROTOCOLS[0];
      return { result: { protocolVersion, capabilities: { tools: {} }, serverInfo: { name: 'duncit-gpu-bridge', version: VERSION } } };
    }
    if (method === 'ping') return { result: {} };
    if (method === 'tools/list') return { result: { tools: tools() } };
    if (method === 'tools/call') return this.callTool(id, params);
    return { error: { code: -32_601, message: t('gpuBridge.mcp.noMethod', { method }) } };
  }

  private notified(method: string, params: Json): void {
    const id = params.requestId;
    if (method === 'notifications/cancelled' && isId(id)) this.running.get(id)?.abort();
  }

  /** One line in; its answer, when it wants one, goes out through `write`. */
  async receive(line: string): Promise<void> {
    let message: Json;
    try {
      message = record(JSON.parse(line) as unknown);
    } catch {
      this.write({ jsonrpc: '2.0', id: null, error: { code: -32_700, message: t('gpuBridge.mcp.notJson') } });
      return;
    }
    const method = text(message.method);
    if (!isId(message.id)) {
      this.notified(method, record(message.params));
      return;
    }
    const answer = await this.answer(method, message.id, record(message.params));
    if (answer) this.write({ jsonrpc: '2.0', id: message.id, ...answer });
  }

  stopAll(): void {
    for (const stop of this.running.values()) stop.abort();
  }
}

/** Serve until standard input closes; whatever is rendering for the chat is stopped with it. */
export async function serveMcp(deps: McpDeps, input: Readable, output: Writable): Promise<void> {
  const server = new McpServer(deps, (message) => {
    output.write(`${JSON.stringify(message)}\n`);
  });
  const pending = new Set<Promise<void>>();
  for await (const line of createInterface({ input, crlfDelay: Number.POSITIVE_INFINITY })) {
    if (line.trim() === '') continue;
    const work: Promise<void> = server.receive(line).finally(() => pending.delete(work));
    pending.add(work);
  }
  server.stopAll();
  await Promise.all(pending);
}
