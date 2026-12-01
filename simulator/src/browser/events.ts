/**
 * What happened in a session, in order. The API server reads everything after
 * the last number it saw and keeps it; this buffer only has to outlast a slow
 * poll, so it is bounded and drops the oldest.
 */

export type EventCategory = 'SESSION' | 'INTERACTION' | 'CONSOLE' | 'NETWORK' | 'SECURITY' | 'RECORDING' | 'AUTOMATION';
export type EventActor = 'HUMAN' | 'AI' | 'SYSTEM';
export type EventData = Record<string, string | number | boolean>;

export interface WorkerEvent {
  seq: number;
  at: string;
  category: EventCategory;
  type: string;
  actor: EventActor;
  data: EventData;
}

type Listener = (event: WorkerEvent) => void;

const KEEP = 2_000;

export class EventLog {
  private readonly entries: WorkerEvent[] = [];
  private readonly listeners = new Set<Listener>();
  private seq = 0;

  add(category: EventCategory, type: string, actor: EventActor, data: EventData = {}): WorkerEvent {
    this.seq += 1;
    const event: WorkerEvent = { seq: this.seq, at: new Date().toISOString(), category, type, actor, data };
    this.entries.push(event);
    if (this.entries.length > KEEP) this.entries.shift();
    for (const listener of this.listeners) listener(event);
    return event;
  }

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  after(seq: number, limit: number): WorkerEvent[] {
    return this.entries.filter((event) => event.seq > seq).slice(0, limit);
  }

  get last(): number {
    return this.seq;
  }
}
