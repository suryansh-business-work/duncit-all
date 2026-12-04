/**
 * Cuts a reply the model is still writing into pieces worth speaking: a whole
 * sentence as soon as it ends, or a long clause at a comma, so the voice can
 * start on the first phrase while the rest is being written. Also lifts the
 * end-of-call marker the agent is told to add, which is never spoken.
 */

export const END_CALL_MARKER = '[END_CALL]';
const SENTENCE_END = /[.!?।\n]\s/;
/** A clause this long is spoken at its comma rather than waiting for the full stop. */
const CLAUSE_CHARS = 60;

export class SpeechChunker {
  private buffer = '';
  private ended = false;

  /** Whether the agent asked to end the call in this reply. */
  get endRequested(): boolean {
    return this.ended;
  }

  /** Add streamed text; returns the pieces now ready to speak. */
  push(delta: string): string[] {
    this.buffer += delta;
    this.liftMarker();
    const ready: string[] = [];
    for (;;) {
      const piece = this.nextPiece();
      if (!piece) break;
      ready.push(piece);
    }
    return ready;
  }

  /** The rest of the reply once the model is done. */
  finish(): string {
    this.liftMarker();
    const rest = this.buffer.trim();
    this.buffer = '';
    return rest;
  }

  private liftMarker(): void {
    if (!this.buffer.includes(END_CALL_MARKER)) return;
    this.ended = true;
    this.buffer = this.buffer.replaceAll(END_CALL_MARKER, '');
  }

  private nextPiece(): string | null {
    // Hold back a possible half-written marker.
    const safe = this.buffer.includes('[') ? this.buffer.slice(0, this.buffer.lastIndexOf('[')) : this.buffer;
    const sentence = SENTENCE_END.exec(safe);
    let cut = sentence ? sentence.index + 1 : -1;
    if (cut < 0 && safe.length >= CLAUSE_CHARS) {
      const comma = safe.lastIndexOf(', ');
      if (comma > 10) cut = comma + 1;
    }
    if (cut <= 0) return null;
    const piece = this.buffer.slice(0, cut).trim();
    this.buffer = this.buffer.slice(cut);
    return piece || null;
  }
}
