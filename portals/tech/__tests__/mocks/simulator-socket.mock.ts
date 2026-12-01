import { vi } from 'vitest';

type Listener = (payload?: any) => void;

/** A socket the test is the other end of: it fires what the server sends and answers what the page asks. */
export class FakeSocket {
  readonly sent: { event: string; payload: any }[] = [];
  readonly disconnect = vi.fn();
  readonly timeout = vi.fn(() => this.timed);
  /** What the server answers to `simulator:watch`. */
  watchAnswer = { ok: true, code: '' };
  /** What the server answers to `simulator:input`; null when the answer never comes. */
  inputAnswer: { ok: boolean; code: string } | null = { ok: true, code: 'OK' };
  private readonly listeners = new Map<string, Listener>();
  private readonly timed = {
    emit: (event: string, payload: any, done: (error: Error | null, answer?: unknown) => void) => {
      this.sent.push({ event, payload });
      if (this.inputAnswer) done(null, this.inputAnswer);
      else done(new Error('operation has timed out'));
    },
  };

  on(event: string, listener: Listener): this {
    this.listeners.set(event, listener);
    return this;
  }

  emit(event: string, payload: any, ack?: (answer: unknown) => void): this {
    this.sent.push({ event, payload });
    if (event === 'simulator:watch') ack?.(this.watchAnswer);
    return this;
  }

  fire(event: string, payload?: unknown): void {
    this.listeners.get(event)?.(payload);
  }

  /** Every input event sent, batches joined. */
  inputs(): any[] {
    return this.sent.filter(({ event }) => event === 'simulator:input').flatMap(({ payload }) => payload.events);
  }
}

/** The socket the page opened last, and the `io` it opened it with. */
export const sockets = {
  last: new FakeSocket(),
  io: vi.fn(() => {
    sockets.last = new FakeSocket();
    return sockets.last;
  }),
};
