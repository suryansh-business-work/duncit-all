/**
 * How the camera phone and the watching phone talk over the venue's Wi-Fi: one
 * TCP connection carrying packets, each its length (4 bytes, big end first) and
 * then its sealed bytes.
 */

const HEADER = 4;

export function packed(payload: Uint8Array): Uint8Array {
  const packet = new Uint8Array(HEADER + payload.byteLength);
  new DataView(packet.buffer).setUint32(0, payload.byteLength);
  packet.set(payload, HEADER);
  return packet;
}

/**
 * Puts packets back together from whatever pieces the connection hands over.
 * The returned function answers false for a packet longer than `maxBytes`: the
 * other side is not a camera phone, and the connection should be closed.
 */
export function unpacker(
  maxBytes: number,
  onPacket: (payload: Uint8Array) => void,
): (chunk: Uint8Array) => boolean {
  let pieces: Uint8Array[] = [];
  let held = 0;

  const joined = () => {
    const [only] = pieces;
    if (only && pieces.length === 1) return only;
    const whole = new Uint8Array(held);
    let at = 0;
    for (const piece of pieces) {
      whole.set(piece, at);
      at += piece.byteLength;
    }
    return whole;
  };

  return (chunk) => {
    pieces.push(chunk);
    held += chunk.byteLength;
    while (held >= HEADER) {
      const bytes = joined();
      pieces = [bytes];
      const size = new DataView(bytes.buffer, bytes.byteOffset, HEADER).getUint32(0);
      if (size > maxBytes) return false;
      const end = HEADER + size;
      if (held < end) return true;
      onPacket(bytes.slice(HEADER, end));
      pieces = [bytes.slice(end)];
      held -= end;
    }
    return true;
  };
}
