import { isMovement, merged, type InputEvent } from './input';

/** About 30 batches a second. */
export const BEAT_MS = 33;
/** The most the server takes in one message. */
export const MAX_BATCH = 60;

type Send = (events: InputEvent[]) => Promise<string>;

/**
 * Sends what a hand did, in the order it did it. One batch is on its way at a
 * time: a press and its release sent apart could arrive the other way round.
 */
export class InputQueue {
  private waiting: InputEvent[] = [];
  private timer: ReturnType<typeof setTimeout> | null = null;
  private sending = false;
  private readonly send: Send;
  private readonly onAnswer: (code: string) => void;

  constructor(send: Send, onAnswer: (code: string) => void) {
    this.send = send;
    this.onAnswer = onAnswer;
  }

  push(event: InputEvent): void {
    const joined = merged(this.waiting.at(-1), event);
    if (joined) this.waiting[this.waiting.length - 1] = joined;
    else this.waiting.push(event);
    if (isMovement(event)) this.timer ??= setTimeout(() => this.flush(), BEAT_MS);
    else this.flush();
  }

  /** Forgets what was not sent. */
  stop(): void {
    this.clearTimer();
    this.waiting = [];
  }

  private clearTimer(): void {
    if (this.timer !== null) clearTimeout(this.timer);
    this.timer = null;
  }

  private flush(): void {
    this.clearTimer();
    if (this.sending || this.waiting.length === 0) return;
    this.sending = true;
    this.send(this.waiting.splice(0, MAX_BATCH)).then((code) => {
      this.sending = false;
      // A refusal is for the whole hand, not for one event: what is waiting would be refused too.
      if (code !== 'OK') this.stop();
      this.onAnswer(code);
      this.flush();
    });
  }
}
