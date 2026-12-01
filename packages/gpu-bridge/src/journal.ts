import path from 'node:path';
import type { ToolCall } from './call.js';
import type { ComfyFile } from './comfy.js';
import { readJson, removeFile, writeJson } from './files.js';
import { count, isRecord, list, record, text } from './util.js';

/** A clip ComfyUI has finished: its file, or its frames and how fast they play. */
export interface Rendered {
  files: ComfyFile[];
  fps: number;
  renderMs: number;
}

/** The clip in hand: what it is, how often it was given to ComfyUI, and its file once it is rendered. */
export interface Entry {
  call: ToolCall;
  submits: number;
  /** Empty until it is rendered: the clip, or the frames of one ComfyUI could not save. */
  files: ComfyFile[];
  /** How fast the frames play; 0 for a clip. */
  fps: number;
  render_ms: number;
  /** False once the server took the job back: not to be carried on with, but still known if it comes again. */
  held: boolean;
}

/**
 * The one clip this bridge is in the middle of, on disk before each step, so a
 * crash, a reboot or a power cut carries on from where it was. With no file it
 * is kept in memory, which is all a chat client's own run needs.
 */
export class Journal {
  private current: Entry | null;

  constructor(private readonly file: string | null = null) {
    this.current = file ? readEntry(readJson(file)) : null;
  }

  static in(dir: string): Journal {
    return new Journal(path.join(dir, 'journal.json'));
  }

  get entry(): Entry | null {
    return this.current;
  }

  /** Take up a clip. The same run again keeps what is known about it: it may already be rendered. */
  begin(call: ToolCall): Entry {
    const known = this.current;
    const same = known?.call.request.run_id === call.request.run_id;
    return this.keep(same && known ? { ...known, call, held: true } : { call, submits: 0, files: [], fps: 0, render_ms: 0, held: true });
  }

  /** Written BEFORE the run is handed to ComfyUI, so a crash right after still counts. */
  submitting(): void {
    if (this.current) this.keep({ ...this.current, submits: this.current.submits + 1 });
  }

  /** The clip is handed over anew, under another run. */
  again(): void {
    if (this.current) this.keep({ ...this.current, submits: 0 });
  }

  rendered({ files, fps, renderMs }: Rendered): void {
    if (this.current) this.keep({ ...this.current, files, fps, render_ms: renderMs });
  }

  /** The server took the job back. What is known of it is kept: it may be handed over again under the same run. */
  release(): void {
    if (this.current) this.keep({ ...this.current, held: false });
  }

  clear(): void {
    this.current = null;
    if (this.file) removeFile(this.file);
  }

  private keep(entry: Entry): Entry {
    this.current = entry;
    if (this.file) writeJson(this.file, entry);
    return entry;
  }
}

const readFiles = (raw: unknown): ComfyFile[] =>
  list(raw)
    .filter(isRecord)
    .filter((file) => text(file.filename) !== '')
    .map((file) => ({ filename: text(file.filename), subfolder: text(file.subfolder), type: text(file.type) }));

/** A journal as it was left; anything else is no journal. */
function readEntry(raw: unknown): Entry | null {
  const item = record(raw);
  const call = record(item.call);
  const request = record(call.request);
  if (text(call.id) === '' || text(request.run_id) === '') return null;
  return {
    call: {
      id: text(call.id),
      request: {
        run_id: text(request.run_id),
        workflow: request.workflow,
        output_node: text(request.output_node),
        sampler_node: text(request.sampler_node),
        min_free_ram_mb: count(request.min_free_ram_mb),
      },
    },
    submits: count(item.submits),
    files: readFiles(item.files),
    fps: count(item.fps),
    render_ms: count(item.render_ms),
    held: item.held !== false,
  };
}
