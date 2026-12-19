import { packed, unpacker } from '../packets';

const bytes = (...values: number[]) => Uint8Array.from(values);

describe('packets on the Wi-Fi', () => {
  it('puts the length before the bytes, big end first', () => {
    expect(Array.from(packed(bytes(7, 8, 9)))).toEqual([0, 0, 0, 3, 7, 8, 9]);
    expect(Array.from(packed(new Uint8Array(300)).slice(0, 4))).toEqual([0, 0, 1, 44]);
  });

  it('puts packets back together whatever pieces they arrive in', () => {
    const whole = [...packed(bytes(1, 2, 3)), ...packed(bytes()), ...packed(bytes(4))];
    for (const step of [1, 2, 5, whole.length]) {
      const got: number[][] = [];
      const read = unpacker(10, (payload) => got.push(Array.from(payload)));
      for (let at = 0; at < whole.length; at += step)
        expect(read(Uint8Array.from(whole.slice(at, at + step)))).toBe(true);
      expect(got).toEqual([[1, 2, 3], [], [4]]);
    }
  });

  it('refuses a packet longer than it should ever be', () => {
    const onPacket = jest.fn();
    expect(unpacker(2, onPacket)(packed(bytes(1, 2, 3)))).toBe(false);
    expect(onPacket).not.toHaveBeenCalled();
  });
});
