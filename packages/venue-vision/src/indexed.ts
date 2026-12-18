/**
 * `list[index]`, typed as present. The tracker and filter maths only read
 * inside arrays they sized themselves, so a miss is a bug: it throws here
 * instead of turning into a NaN that would quietly corrupt a track.
 */
export function itemAt<T>(list: ArrayLike<T>, index: number): T {
  'worklet';
  const value = list[index];
  if (value === undefined) throw new RangeError(`venue-vision:index=${index},length=${list.length}`);
  return value;
}
