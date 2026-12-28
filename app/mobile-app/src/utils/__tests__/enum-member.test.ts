import { enumMember } from '@/utils/enum-member';

const Size = { Small: 'SMALL', Large: 'LARGE' } as const;

describe('enumMember', () => {
  it('gives the member a value names, and the fallback for one it does not know', () => {
    expect(enumMember(Size, 'LARGE', Size.Small)).toBe('LARGE');
    expect(enumMember(Size, 'HUGE', Size.Small)).toBe('SMALL');
  });
});
